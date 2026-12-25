import json
from pathlib import Path

from evals.scout_scoring import score_files


def test_scores_the_share_of_changed_files_found():
    score = score_files(predicted=["a.py", "b.py", "x.py"], truth=["a.py", "c.py"])
    assert (score["recall"], score["precision"], score["hit"]) == (0.5, 1 / 3, True)


def test_no_prediction_scores_zero():
    assert score_files([], ["a.py"]) == {"recall": 0.0, "precision": 0.0, "hit": False}


def test_every_task_names_a_commit_and_the_files_that_fixed_it():
    tasks = json.loads((Path(__file__).parent.parent / "evals" / "tasks" / "tasks.json").read_text())
    assert len(tasks) >= 24
    for task in tasks:
        assert len(task["base_sha"]) == 40 and task["files"] and task["title"] and task["body"]
