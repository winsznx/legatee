export const Exit = { clean: 0, attention: 1, unchecked: 2, usage: 3 } as const;
export type Exit = (typeof Exit)[keyof typeof Exit];
