import { findUser, updateRefBalance } from '../database/users.js';
import { parseReferrerId } from './referrer.js';


export const addRefBalance = async (payload: string | null | undefined, amount: number, buyerId: string | number) => {
    const referrerId = parseReferrerId(payload, buyerId);
    if (!referrerId) return;

    const referrer = await findUser(referrerId);
    if (referrer) {
        // Атомарное прибавление: параллельные начисления не теряются
        await updateRefBalance(referrer.id, amount * (referrer.ref_proc / 100));
    }
};
