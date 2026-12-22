"""Home-Überblick aus Artificial Analysis (gespeicherter Stand, Erneuerung im Hintergrund, siehe insights.py)."""

from fastapi import APIRouter, Request

from ..insights import InsightsService
from ..schemas import InsightsResponse
from ..security import CurrentUser

router = APIRouter(prefix='/api', tags=['insights'])


@router.get('/insights', response_model=InsightsResponse)
async def get_insights(request: Request, user: CurrentUser) -> InsightsResponse:
    service: InsightsService = request.app.state.insights
    snapshot = await service.latest()
    if service.is_stale(snapshot):
        service.refresh_in_background()

    if service.refreshing:
        status = 'refreshing'
    elif snapshot is not None:
        status = 'ok'
    else:
        status = 'unavailable'

    if snapshot is None:
        return InsightsResponse(status=status, message=service.last_error)
    return InsightsResponse(
        status=status,
        as_of=snapshot.created_at,
        models=snapshot.data.get('models', []),
        news=snapshot.data.get('news', []),
        features=snapshot.data.get('features', [])[:3],  # older snapshots have none; at most 3 (AGALL-165)
        message=service.last_error,
    )
