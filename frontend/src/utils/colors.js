// Every project gets its own steady color, so you can tell them apart at a glance.
// The CSS turns the number into a soft background and a stronger border.
export const chipStyle = (projectId) => ({ "--chip-h": (projectId * 67) % 360 });