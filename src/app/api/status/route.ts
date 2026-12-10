import { connection } from "next/server";
import { handleStatus } from "@/lib/server/ask-handler";

export async function GET() {
  await connection(); // always read the index at request time, never at build time
  return handleStatus();
}
