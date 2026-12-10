import { handleAsk } from "@/lib/server/ask-handler";

export async function POST(request: Request) {
  return handleAsk(request);
}
