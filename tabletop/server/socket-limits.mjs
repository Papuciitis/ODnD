// Pending authentication has its own small pool and a fixed acceptance deadline.
export const SOCKET_LIMITS=Object.freeze({pending:4,authenticated:32,helloMs:10000});
