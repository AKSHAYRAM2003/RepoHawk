"""Backpack: the parts of a repository that matter most, in one text that fits an AI chat."""
import asyncio
import os
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.v1.routers import backpack as router
from app.backpack import service
from app.backpack.pack import NoSuchFolder, count_tokens, make_pack, mask, outline

LOGIC = "".join(f"    if user.level == {i}:\n        return allow(user, {i})\n" for i in range(30))
NODES = [{"id": "api", "data": {"label": "API", "tech": "FastAPI"}}, {"id": "db", "data": {"label": "Database"}}]
EDGES = [{"source": "api", "target": "db", "label": "reads"}]


@pytest.fixture
def repo(tmp_path):
    files = {
        "README.md": "# Shop\nSells things.\n",
        "requirements.txt": "fastapi\n",
        "app/__init__.py": "",
        "app/core.py": f"def decide(user):\n{LOGIC}",
        "app/log_config.py": f"def decide_logging(user):\n{LOGIC}",
        "app/orders.py": "from app.core import decide\nfrom app import log_config\n\ndef order(user):\n    return decide(user)\n",
        "app/cart.py": "from app.core import decide\nfrom app import log_config\n\ndef cart(user):\n    return decide(user)\n",
        "tests/test_core.py": "def test_decide():\n    assert True\n",
        ".env": "STRIPE_KEY=never-pack-me-please\n",
        "server.pem": "never-pack-me-either\n",
        "package-lock.json": "{}\n",
        "logo.png": "binary\n",
    }
    for path, text in files.items():
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).write_text(text)
    return tmp_path


def pack(root, budget=32_000, folder=""):
    return make_pack(str(root), "acme/shop", "abc1234", NODES, EDGES, budget, folder)


def paths(result):
    return [f["path"] for f in result["full"]]


# ── What goes in ─────────────────────────────────────────────────────────────

def test_a_small_repository_fits_completely(repo):
    result = pack(repo)
    assert {"README.md", "app/core.py", "app/orders.py", "tests/test_core.py"} <= set(paths(result))
    assert result["outlined"] == []
    assert "Sells things." in result["text"] and "acme/shop" in result["text"] and "abc1234" in result["text"]


def test_the_architecture_and_the_folder_tree_are_included(repo):
    text = pack(repo)["text"]
    assert "API (FastAPI)" in text and "API -> Database: reads" in text
    assert "app/\n" in text and "  core.py" in text


def test_private_files_never_appear_not_even_by_name(repo):
    text = pack(repo)["text"]
    assert "never-pack-me" not in text and "server.pem" not in text


def test_a_link_out_of_the_repository_is_not_followed(repo, tmp_path_factory):
    outside = tmp_path_factory.mktemp("outside") / "secret.py"
    outside.write_text("OUTSIDE = 1\n")
    os.symlink(outside, repo / "app" / "link.py")
    assert "OUTSIDE" not in pack(repo)["text"]


def test_locks_images_and_generated_files_are_left_out_with_a_reason(repo):
    (repo / "app" / "bundle.js").write_text("x" * 20_000)
    left = {f["path"]: f["why"] for f in pack(repo)["left_out"]}
    assert left["package-lock.json"] == "generated"
    assert left["logo.png"] == "not text"
    assert left["app/bundle.js"] == "generated"


def test_a_file_with_undecodable_bytes_is_not_text(repo):
    (repo / "app" / "blob.dat").write_bytes(b"\x00\xff\x00")
    assert {"path": "app/blob.dat", "why": "not text"} in pack(repo)["left_out"]


# ── What matters first ───────────────────────────────────────────────────────

def test_code_others_depend_on_comes_before_logging_and_tests(repo):
    order = paths(pack(repo))
    assert order[0] == "README.md"
    assert order.index("app/core.py") < order.index("app/log_config.py")
    assert order.index("app/core.py") < order.index("tests/test_core.py")


def test_an_entry_point_goes_early_even_with_little_logic(repo):
    (repo / "app" / "main.py").write_text("from app.orders import order\n\norder(None)\n")
    order = paths(pack(repo))
    assert order.index("app/main.py") < order.index("app/orders.py")


def test_demo_code_waits_behind_the_real_code(repo):
    (repo / "docs_src").mkdir()
    (repo / "docs_src" / "main.py").write_text(f"def demo(user):\n{LOGIC}")
    order = paths(pack(repo))
    assert order.index("docs_src/main.py") > order.index("app/log_config.py")


def test_a_plugin_index_is_not_an_entry_point(repo):
    (repo / "plugins" / "mail").mkdir(parents=True)
    (repo / "plugins" / "mail" / "index.ts").write_text("export const name = 'mail';\n")
    order = paths(pack(repo))
    assert order.index("plugins/mail/index.ts") > order.index("app/core.py")


def test_a_very_long_left_out_list_is_shortened_but_counted(repo):
    for i in range(700):
        (repo / f"photo_{i}.png").write_text("x")
    result = pack(repo)
    assert len(result["left_out"]) == 200 and result["left_out_count"] == 703  # and a lock, a logo, an empty file


@pytest.fixture
def big(repo):
    for i in range(150):
        body = "".join(f"    if n == {j}:\n        return {i} * n + {j}\n" for j in range(120))
        (repo / "app" / f"part_{i:03}.py").write_text(f"def part_{i}(n):\n{body}")
    return repo


@pytest.mark.parametrize("budget", [32_000, 128_000])
def test_a_pack_never_goes_over_its_budget_and_uses_most_of_it(big, budget):
    result = pack(big, budget)
    assert result["tokens"] == count_tokens(result["text"]) <= budget
    assert result["tokens"] > budget * 0.6
    assert result["repo_tokens"] > budget


def test_files_that_do_not_fit_are_outlined(big):
    result = pack(big)
    assert "app/core.py" in paths(result)
    assert result["outlined"]
    name = result["outlined"][0]
    assert name not in paths(result)
    assert f'<outline path="{name}">' in result["text"]


def test_a_tight_pack_does_not_spend_space_on_prose_or_tests(big):
    (big / "docs").mkdir()
    (big / "docs" / "guide.md").write_text("# Guide\n")
    assert {"docs/guide.md", "tests/test_core.py"} <= {f["path"] for f in pack(big)["left_out"]}


def test_every_file_is_accounted_for_once(big):
    result = pack(big)
    seen = paths(result) + result["outlined"] + [f["path"] for f in result["left_out"]]
    assert len(seen) == len(set(seen))
    assert {f"app/part_{i:03}.py" for i in range(150)} <= set(seen)


def test_one_huge_file_does_not_push_everything_else_out(repo):
    (repo / "app" / "core.py").write_text("".join(f"def f{i}(user):\n{LOGIC}\n" for i in range(70)))
    result = pack(repo)
    assert "app/core.py" in result["outlined"] and "app/orders.py" in paths(result)


def test_a_huge_folder_tree_is_folded_to_stay_in_budget(repo):
    for i in range(6_000):
        folder = repo / "data" / f"group_{i % 60}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"record_number_{i}.txt").write_text("x\n")
    result = pack(repo)
    assert result["tokens"] <= 32_000 and "app/core.py" in paths(result)
    assert "files)" in result["text"]


def test_the_same_code_gives_the_same_pack(big):
    assert pack(big) == pack(big)


# ── One folder ───────────────────────────────────────────────────────────────

def test_a_folder_limits_the_pack(repo):
    result = pack(repo, folder="app/")
    assert result["full"] and all(p.startswith("app/") for p in paths(result))


@pytest.mark.parametrize("folder", ["nope", "../", "/etc", "ap"])
def test_a_folder_that_is_not_there_is_refused(repo, folder):
    with pytest.raises(NoSuchFolder):
        pack(repo, folder=folder)


# ── Outlines ─────────────────────────────────────────────────────────────────

def test_a_python_outline_keeps_names_and_drops_bodies():
    text = "import os\n\nclass Shop(Base):\n    size = 1\n\n    @cached\n    async def sell(self, item: str) -> int:\n        secret_step()\n\ndef close():\n    pass\n"
    assert outline("a.py", text) == "class Shop(Base):\n  async def sell(self, item: str) -> int:\ndef close():"


def test_a_typescript_outline_sees_exports_and_arrow_functions():
    text = ("export interface Item { id: string }\nexport const Card = ({ id }: Item) => {\n  return <p>{id}</p>;\n};\n"
            "export default function Page() {\n  return null;\n}\nclass Cart {\n  add(id: string) { this.x = id; }\n}\n")
    found = outline("a.tsx", text)
    for part in ("interface Item", "Card = ({ id }: Item) =>", "function Page()", "class Cart", "  add(id: string)"):
        assert part in found
    assert "return" not in found and "this.x" not in found


def test_a_go_outline():
    assert "func (s *Shop) Sell(id int) error" in outline("a.go", "package a\n\nfunc (s *Shop) Sell(id int) error {\n\treturn nil\n}\n")


def test_other_languages_have_no_outline():
    assert outline("a.rs", "fn main() {}") == ""


# ── Secrets ──────────────────────────────────────────────────────────────────

# Joined here so that no scanner takes this file for a leak.
@pytest.mark.parametrize("secret", [
    "AKIA" + "ABCDEFGHIJKLMNOP", "ghp_" + "a1B2" * 9, "github_pat_" + "a1B2" * 10, "sk-" + "proj-" + "a1B2" * 8,
    "sk_live_" + "a1B2" * 6, "xoxb-" + "1234567890-abcdefghij", "AIza" + "a1B2c" * 7,
    "eyJ" + "hbGciOiJI" + ".eyJ" + "zdWIiOiIx" + ".abcDEF123456",
    "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\nxyz\n-----END RSA PRIVATE KEY-----",
])
def test_known_secret_formats_are_masked(secret):
    text, found = mask("a.py", f"before {secret} after")
    assert found == 1 and secret not in text
    assert text.startswith("before ") and text.endswith(" after")


def test_a_password_in_an_address_is_masked_and_the_rest_kept():
    text, found = mask("a.py", 'url = "postgres://shop:hunter22@db:5432/shop"')
    assert found == 1 and "hunter22" not in text and "postgres://shop:" in text and "@db:5432/shop" in text


@pytest.mark.parametrize("path,line,value", [
    ("a.py", 'DB_PASSWORD = "correct-horse-1"', "correct-horse-1"),
    ("a.ts", "apiKey: 'zxcvbnm12345',", "zxcvbnm12345"),
    ("a.json", '"client_secret": "zxcvbnm12345"', "zxcvbnm12345"),
    ("deploy.yml", "  api_token: zxcvbnm12345", "zxcvbnm12345"),
    (".env.example", "SECRET_KEY=zxcvbnm12345", "zxcvbnm12345"),
    ("a.py", 'SECRET_KEY: str = "zxcvbnm12345"', "zxcvbnm12345"),
    ("a.py", 'os.getenv("SECRET_KEY", "zxcvbnm12345")', "zxcvbnm12345"),
    ("a.ts", "process.env.API_KEY || 'zxcvbnm12345'", "zxcvbnm12345"),
    ("compose.yml", "  - POSTGRES_PASSWORD=zxcvbnm12345", "zxcvbnm12345"),
    ("compose.yml", '  - "POSTGRES_PASSWORD=zxcvbnm12345"', "zxcvbnm12345"),
    ("deploy/Dockerfile", "ENV API_KEY=zxcvbnm12345", "zxcvbnm12345"),
    ("Dockerfile", "ENV API_KEY zxcvbnm12345", "zxcvbnm12345"),
    ("run.sh", "export AUTH_TOKEN=zxcvbnm12345", "zxcvbnm12345"),
])
def test_values_given_to_secret_sounding_names_are_masked(path, line, value):
    text, found = mask(path, line)
    assert found == 1 and value not in text


@pytest.mark.parametrize("line", [
    "token = request.headers.get('x')", "password: str", "max_tokens = 128000", 'const token = useToken("page");',
    "password=os.environ['DB_PASSWORD']", 'def login(password: str, role="administrator"):',
    'FIELDS = ["password", "username_field"]', "tokens_in: int = 0",
])
def test_ordinary_code_is_not_masked(line):
    assert mask("a.py", line) == (line, 0)


def test_yaml_references_are_not_masked():
    assert mask("ci.yml", "token: ${{ secrets.DEPLOY }}")[1] == 0


def test_masked_secrets_are_counted_and_gone_from_the_pack(repo):
    (repo / "app" / "pay.py").write_text('PAYMENT_SECRET = "zxcvbnm12345"\n')
    result = pack(repo)
    assert result["masked"] == 1 and "zxcvbnm12345" not in result["text"]


@pytest.mark.parametrize("name", ["prod.env", "live.tfvars", "terraform.tfstate"])
def test_settings_files_that_hold_live_values_are_private(repo, name):
    (repo / "deploy").mkdir()
    (repo / "deploy" / name).write_text("PLAIN=never-pack-me-at-all\n")
    assert "never-pack-me" not in pack(repo)["text"] and name not in pack(repo)["text"]


def test_a_secret_on_the_cut_of_a_long_readme_is_masked_first(big):
    (big / "README.md").write_text("word " * 796 + 'password: "zxcvbnm-qwertyuiop-12345"\n' + "more words\n" * 9_000)
    result = pack(big)
    assert "README.md" in result["outlined"] and "zxcvb" not in result["text"]


def test_a_secret_on_the_cut_of_a_long_signature_is_masked_first(big):
    token = "ghp_" + "a1B2" * 9
    body = "".join(f"    if n == {j}:\n        return {j}\n" for j in range(4_000))
    (big / "app" / "main.py").write_text(f"def start({'argument, ' * 28}key='{token}'):\n{body}")
    result = pack(big)
    assert "app/main.py" in result["outlined"] and "ghp_" not in result["text"]


# ── Hostile repositories ─────────────────────────────────────────────────────

@pytest.mark.parametrize("text", ["sk-" * 160_000, "eyJ-" * 120_000, "password" * 60_000, "://a:" * 100_000,
                                  "-----BEGIN PRIVATE KEY-----" * 18_000, "password: " * 50_000])
def test_masking_stays_fast_on_hostile_text(text):
    import time
    start = time.time()
    mask("a.yml", text)
    assert time.time() - start < 2


def test_code_that_breaks_the_import_reader_is_still_packed(repo):
    (repo / "package.json").write_text('{"name": {}}')
    assert "app/core.py" in paths(pack(repo))


def test_very_deep_code_has_no_outline_instead_of_a_crash():
    text = "".join("    " * 0 + " " * i + f"class A{i}:\n" for i in range(1_500)) + " " * 1_500 + "pass\n"
    assert isinstance(outline("a.py", text), str)


# ── Getting the code ─────────────────────────────────────────────────────────

REPO_ID = str(uuid.uuid4())


@pytest.fixture
def clones(tmp_path, monkeypatch):
    monkeypatch.setattr("app.agents.nodes.git_cloner.CLONE_BASE_DIR", str(tmp_path / "clones"))
    monkeypatch.setattr(service, "head_commit", lambda root: "abc1234def")
    return tmp_path / "clones"


def build(**changes):
    return asyncio.run(service.build(**{
        "repo_id": REPO_ID, "url": "https://github.com/acme/shop", "token": None, "name": "acme/shop",
        "nodes": NODES, "edges": EDGES, "budget": 32_000, "folder": "", **changes}))


def fake_download(monkeypatch, fail=False):
    asked = []

    async def download(state):
        from app.agents.nodes.git_cloner import get_clone_path
        asked.append(state["repo_id"])
        if fail:
            return {"error": "https://x-access-token:tok@github.com failed"}
        root = get_clone_path(state["repo_id"])
        os.makedirs(root)
        with open(os.path.join(root, "app.py"), "w") as handle:
            handle.write("def fresh():\n    return 1\n")
        return {"cloned_path": root}

    monkeypatch.setattr(service, "_download", download)
    return asked


def test_the_copy_the_analysis_kept_is_reused_and_left_alone(clones, monkeypatch):
    asked = fake_download(monkeypatch)
    (clones / REPO_ID).mkdir(parents=True)
    (clones / REPO_ID / "kept.py").write_text("def kept():\n    return 1\n")
    assert "def kept" in build()["text"]
    assert asked == [] and (clones / REPO_ID / "kept.py").exists()


def test_without_a_copy_the_code_is_downloaded_and_removed(clones, monkeypatch):
    asked = fake_download(monkeypatch)
    result = build()
    assert "def fresh" in result["text"] and result["commit"] == "abc1234def"
    assert result["filename"] == "acme-shop-backpack-32k.txt"
    assert len(asked) == 1 and os.listdir(clones) == []


def test_the_download_is_removed_when_packing_fails(clones, monkeypatch):
    fake_download(monkeypatch)
    with pytest.raises(NoSuchFolder):
        build(folder="nope")
    assert os.listdir(clones) == []


def test_a_repository_that_never_finishes_is_stopped_and_removed(clones, monkeypatch):
    fake_download(monkeypatch)
    monkeypatch.setattr(service, "PACK_SECONDS", 0.01)
    with pytest.raises(service.TooSlow):
        build()
    assert os.listdir(clones) == []


def test_two_packs_at_once_do_not_share_a_folder(clones, monkeypatch):
    asked = fake_download(monkeypatch)
    build(), build()
    assert len(set(asked)) == 2


def test_a_failed_download_does_not_repeat_the_token(clones, monkeypatch):
    fake_download(monkeypatch, fail=True)
    with pytest.raises(service.CannotDownload) as error:
        build(token="tok")
    assert "tok" not in str(error.value)


# ── The endpoint ─────────────────────────────────────────────────────────────

class FakeDb:
    def __init__(self, repo):
        self.repo = repo

    async def get(self, model, key):
        return self.repo

    async def close(self):
        pass


def call(monkeypatch, status="complete", work=None, **limits):
    async def nothing(*_, **__):
        return None

    async def diagram(*_):
        return {"nodes": NODES, "edges": EDGES}

    monkeypatch.setattr(router, "backpack_limiter", nothing)
    monkeypatch.setattr(router.service, "diagram_for", diagram)
    monkeypatch.setattr(router.service, "build", work or answering({"text": "ok"}))
    for name, value in limits.items():
        monkeypatch.setattr(router, name, value)
    repo = SimpleNamespace(id=uuid.uuid4(), github_url="https://github.com/acme/shop", owner="acme", name="shop",
                           has_results=status == "complete")
    user = SimpleNamespace(id=uuid.uuid4(), github_access_token=None)
    return asyncio.run(router.pack(router.PackRequest(budget=32_000), SimpleNamespace(state=SimpleNamespace()),
                                   repo.id, FakeDb(repo), user))


def refused(monkeypatch, **changes):
    with pytest.raises(HTTPException) as error:
        call(monkeypatch, **changes)
    return error.value.status_code


def answering(pack, after=0):
    async def work(**_):
        await asyncio.sleep(after)
        return pack
    return work


def raising(error):
    async def work(**_):
        raise error
    return work


def test_the_endpoint_returns_the_pack(monkeypatch):
    assert call(monkeypatch) == {"text": "ok"}


def test_the_endpoint_explains_each_failure(monkeypatch):
    assert refused(monkeypatch, status="analyzing") == 409
    assert refused(monkeypatch, work=raising(NoSuchFolder())) == 422
    assert refused(monkeypatch, work=raising(service.CannotDownload())) == 502
    assert refused(monkeypatch, work=raising(service.TooSlow())) == 504
    assert refused(monkeypatch, work=raising(RuntimeError("inner detail"))) == 500


def test_a_slow_repository_does_not_hold_the_request(monkeypatch):
    assert refused(monkeypatch, work=answering({}, after=5), TIME_LIMIT=0.05) == 504


def test_only_the_offered_sizes_are_accepted():
    with pytest.raises(ValueError):
        router.PackRequest(budget=5_000_000)


def test_the_endpoint_checks_who_owns_the_repository():
    from fastapi.dependencies.utils import get_dependant
    names = {d.call.__name__ for d in get_dependant(path="/", call=router.pack).dependencies}
    assert "owned" in names and "get_current_user" in names


# ── Stopping ─────────────────────────────────────────────────────────────────

def test_a_stopped_pack_ends_at_once_and_leaves_nothing_behind(clones, monkeypatch):
    fake_download(monkeypatch)

    async def never(**_):
        await asyncio.sleep(60)

    monkeypatch.setattr(service, "_pack", never)

    async def main():
        packing = asyncio.create_task(service.run(REPO_ID, 90, url="https://github.com/acme/shop", token=None,
                                                  name="acme/shop", nodes=[], edges=[], budget=32_000, folder=""))
        while not (clones.exists() and os.listdir(clones)):
            await asyncio.sleep(0.01)
        assert not service.stop("another repository")
        assert service.stop(REPO_ID)
        with pytest.raises(service.Stopped):
            await packing
        assert not service.stop(REPO_ID)

    asyncio.run(main())
    assert os.listdir(clones) == []


def test_the_endpoint_says_that_it_was_stopped(monkeypatch):
    async def stopped(**_):
        raise asyncio.CancelledError

    assert call(monkeypatch, work=stopped) == {"stopped": True}


def test_only_the_owner_can_stop_a_pack():
    from fastapi.dependencies.utils import get_dependant
    assert "owned" in {d.call.__name__ for d in get_dependant(path="/", call=router.stop).dependencies}
