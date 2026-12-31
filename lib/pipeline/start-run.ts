import { deleteProviderKey, updateRun } from "../store/queries";

export async function startRun(id: string, begin: () => Promise<{ runId: string }>): Promise<void> {
  try {
    const { runId } = await begin();
    await updateRun(id, { workflowId: runId });
  } catch (error) {
    await deleteProviderKey(id);
    await updateRun(id, { status: "failed", error: "The run couldn't be started." });
    throw error;
  }
}
