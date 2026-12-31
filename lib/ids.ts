import { randomBytes } from "node:crypto";

export const newId = () => randomBytes(5).toString("hex");
export const newKey = () => `lgt_${randomBytes(24).toString("base64url")}`;
