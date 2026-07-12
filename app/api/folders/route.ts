import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export type FolderNode = {
  name: string;
  path: string; // dir_path value used to filter samples for this exact folder
  count: number; // direct sample count in this folder (non-recursive)
  children: FolderNode[];
};

// Rebuilds the folder tree from the distinct dir_path values already indexed
// in SQLite, so browsing the library never re-touches the filesystem.
function buildTree(rows: { dir_path: string; count: number }[]): FolderNode[] {
  const root: FolderNode = { name: "", path: "", count: 0, children: [] };
  const nodeByPath = new Map<string, FolderNode>([["", root]]);

  for (const row of rows) {
    if (row.dir_path === "") {
      root.count += row.count;
      continue;
    }
    const segments = row.dir_path.split("/");
    let parentPath = "";
    for (let i = 0; i < segments.length; i++) {
      const currentPath = segments.slice(0, i + 1).join("/");
      if (!nodeByPath.has(currentPath)) {
        const node: FolderNode = { name: segments[i], path: currentPath, count: 0, children: [] };
        nodeByPath.set(currentPath, node);
        nodeByPath.get(parentPath)!.children.push(node);
      }
      if (currentPath === row.dir_path) {
        nodeByPath.get(currentPath)!.count += row.count;
      }
      parentPath = currentPath;
    }
  }

  const sortChildren = (node: FolderNode) => {
    node.children.sort((a, b) => a.name.localeCompare(b.name));
    node.children.forEach(sortChildren);
  };
  sortChildren(root);

  return root.children;
}

export async function GET(req: NextRequest) {
  const rootId = req.nextUrl.searchParams.get("rootId");
  if (!rootId) {
    return NextResponse.json({ error: "rootId is required" }, { status: 400 });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT dir_path, COUNT(*) as count FROM samples WHERE root_id = ? AND missing = 0 GROUP BY dir_path`
    )
    .all(Number(rootId)) as { dir_path: string; count: number }[];

  return NextResponse.json({ tree: buildTree(rows) });
}
