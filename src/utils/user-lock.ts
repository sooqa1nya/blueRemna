const queues = new Map<number, Promise<unknown>>();

// Операции с подпиской одного пользователя выполняются строго по очереди.
// Внутри task нельзя повторно вызывать withUserLock для того же пользователя.
export const withUserLock = <T>(userId: string | number, task: () => Promise<T>): Promise<T> => {
    const key = Number(userId);
    const result = (queues.get(key) ?? Promise.resolve()).then(task);
    const tail = result.catch(() => { }).then(() => {
        if (queues.get(key) === tail) queues.delete(key);
    });
    queues.set(key, tail);
    return result;
};
