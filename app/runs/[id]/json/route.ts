export async function GET(_request: Request, { params }: RouteContext<"/runs/[id]/json">) {
  const { id } = await params;
  return Response.json({ id, error: "run_not_found" }, { status: 404 });
}
