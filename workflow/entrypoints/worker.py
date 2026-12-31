"""Worker de la veille quotidienne : enregistre les workflows et démarre."""
import asyncio

import mistralai.workflows as workflows
import workflows.veille_quotidienne  # noqa: F401  (enregistre le workflow)


async def main() -> None:
    classes = workflows.discover_all_workflows_in_package("workflows")
    await workflows.run_worker(classes)


if __name__ == "__main__":
    asyncio.run(main())
