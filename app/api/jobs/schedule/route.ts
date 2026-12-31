import { handleSchedule } from "@vercel/schedules";
import { daily } from "@/lib/pipeline/daily";

export const maxDuration = 120;

export const POST = handleSchedule(daily);
