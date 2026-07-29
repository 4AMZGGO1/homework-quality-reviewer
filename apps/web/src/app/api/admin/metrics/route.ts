import { requireApiAdmin } from "@/lib/api-auth";
import { apiErrorResponse, requestId } from "@/lib/api";
import { metrics } from "@/lib/metrics";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    await requireApiAdmin();
    const { registry } = metrics();
    return new Response(await registry.metrics(), {
      headers: {
        "content-type": registry.contentType,
        "cache-control": "no-store",
        "x-request-id": id,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
