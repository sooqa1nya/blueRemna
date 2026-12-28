import { completePaymentProcessing, lockPaymentForProcessing, revertPaymentProcessing } from '../database/payment.js';
import type { IPayment } from '../database/types.js';
import { bot } from '../bot.js';
import { claimLimitExtended, setLimitExtended } from '../database/user_sub.js';
import { updateRefBalance } from '../database/users.js';
import { addRefBalance } from './add-ref-balance.js';
import { extendDeviceLimit } from './extend-device-limit.js';
import { userSubUpdate } from './userSubUpdate.js';


// Выдаёт услугу по оплаченному счёту. false: счёт уже обработан или обрабатывается.
// При ошибке выдачи счёт возвращается в pending, чтобы её можно было повторить.
export const fulfillPayment = async (payment: IPayment): Promise<boolean> => {
    if (!await lockPaymentForProcessing(payment.id)) return false;

    // Расширение лимита уже выдано по другому счёту: деньги вернём на баланс бота
    let creditToBalance = false;

    try {
        if (payment.months === 0) {
            const userId = Number(payment.user_id);
            if (await claimLimitExtended(userId)) {
                try {
                    await extendDeviceLimit(userId);
                } catch (error) {
                    await setLimitExtended(userId, false);
                    throw error;
                }
            } else {
                await updateRefBalance(userId, Number(payment.amount));
                creditToBalance = true;
            }
        } else {
            await userSubUpdate(payment.user_id, {
                days: payment.months * 30,
                planId: Number(payment.sub_plan_id) || undefined
            });
        }
    } catch (error) {
        await revertPaymentProcessing(payment.id);
        throw error;
    }

    await completePaymentProcessing(payment.id);

    if (creditToBalance) {
        try {
            await bot.api.sendMessage({
                chat_id: payment.user_id,
                text: `ℹ️ Лимит устройств уже был расширен ранее, поэтому ${payment.amount}₽ зачислены на баланс бота.`
            });
        } catch { }
        return true;
    }

    try {
        await addRefBalance(payment.payload, Number(payment.amount), payment.user_id);
    } catch (error) {
        console.error('Ошибка выдачи рефки:', error);
    }

    return true;
};
