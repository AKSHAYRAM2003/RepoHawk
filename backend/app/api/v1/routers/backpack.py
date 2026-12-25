"""Backpack: the parts of a repository that matter most, as one text for any AI chat."""
import asyncio
import logging
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.routers.blind_spots import owned
from app.backpack import service
from app.backpack.pack import NoSuchFolder
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.rate_limit import backpack_limiter
from app.models.repo import Repo
from app.models.user import User

logger = logging.getLogger("repohawk.backpack")
router = APIRouter(prefix="/repos/{repo_id}/backpack", tags=["Backpack"])

TIME_LIMIT = 90  # seconds


class PackRequest(BaseModel):
    budget: Literal[32_000, 128_000, 200_000] = 128_000
    folder: str = Field(default="", max_length=500)


@router.post("")
async def pack(payload: PackRequest, request: Request, repo_id: uuid.UUID = Depends(owned),
               db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    repo = await db.get(Repo, repo_id)
    if repo.analysis_status != "complete":
        raise HTTPException(status_code=409, detail="Wait until this repository has been analysed.")
    request.state.user_id = str(user.id)
    await backpack_limiter(request)
    diagram = await service.diagram_for(db, repo_id)
    work = dict(url=repo.github_url, token=user.github_access_token,
                name=f"{repo.owner}/{(repo.name or '').removesuffix('.git')}",
                nodes=diagram.get("nodes") or [], edges=diagram.get("edges") or [],
                budget=payload.budget, folder=payload.folder)
    await db.close()  # packing can take a while and does not need the database
    try:
        return await service.run(str(repo_id), TIME_LIMIT, **work)
    except service.Stopped:
        return {"stopped": True}
    except (asyncio.TimeoutError, service.TooSlow):
        raise HTTPException(status_code=504, detail="This repository took too long to pack. Try a single folder.")
    except NoSuchFolder:
        raise HTTPException(status_code=422, detail="That folder has no files to pack.")
    except service.CannotDownload:
        raise HTTPException(status_code=502, detail="The repository could not be downloaded. Check that it can still be reached, then try again.")
    except Exception:
        logger.exception("Backpack failed")
        raise HTTPException(status_code=500, detail="This repository could not be packed. Try again.")


@router.post("/stop")
async def stop(repo_id: uuid.UUID = Depends(owned)):
    return {"stopped": service.stop(str(repo_id))}
