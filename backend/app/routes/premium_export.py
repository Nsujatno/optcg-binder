from __future__ import annotations

from fastapi import APIRouter, Depends

from ..contracts.models import PremiumCardExportResponse
from ..dependencies import BackendDependencies, get_backend_dependencies


router = APIRouter(prefix="/api/ai")


@router.get("/premium-cards/export", response_model=PremiumCardExportResponse)
async def export_premium_cards(
    dependencies: BackendDependencies = Depends(get_backend_dependencies),
) -> PremiumCardExportResponse:
    all_cards = await dependencies.client.fetch_all_set_cards()
    cards = await dependencies.recommendation_service.get_premium_catalog(all_cards)
    namespace = dependencies.settings.upstash_vector_namespace
    return PremiumCardExportResponse(
        version=f"{len(cards)}-{namespace}",
        namespace=namespace,
        embeddingModel=dependencies.settings.voyage_embedding_model,
        cards=dependencies.recommendation_service.build_export_records(cards),
    )
