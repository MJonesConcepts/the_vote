## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

On this Windows machine, the CLI is installed at `C:\Users\mjc\AppData\Roaming\Python\Python314\Scripts\graphify.exe` because the user Python Scripts directory is not on `PATH`.

When the user types `/graphify`, use the graphify CLI directly before doing anything else.

Rules:
- For codebase questions, first run `C:\Users\mjc\AppData\Roaming\Python\Python314\Scripts\graphify.exe query "<question>"` when graphify-out/graph.json exists. Use `C:\Users\mjc\AppData\Roaming\Python\Python314\Scripts\graphify.exe path "<A>" "<B>"` for relationships and `C:\Users\mjc\AppData\Roaming\Python\Python314\Scripts\graphify.exe explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `C:\Users\mjc\AppData\Roaming\Python\Python314\Scripts\graphify.exe update .` to keep the graph current (AST-only, no API cost).
