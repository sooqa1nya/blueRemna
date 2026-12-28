import type { IPayment } from '../database/types.js';
import { cryptoBot } from '../services/crypto-bot/index.js';
import { platega } from '../services/platega/index.js';


// Бросает ошибку, если платёжный сервис недоступен. Статус счёта при этом не меняется.
export const isPaymentPaid = async (payment: IPayment): Promise<boolean> => {
    switch (payment.service) {
        case 'Platega':
            return (await platega.getTransactionStatus(payment.payment_id)).status === 'CONFIRMED';
        case 'CryptoBot':
            return (await cryptoBot.getInvoices({ invoice_ids: payment.payment_id })).result.items[0]?.status === 'paid';
        case 'Stars':
            // Записывается только после successful_payment от Telegram
            return true;
        default:
            throw new Error(`Неизвестный сервис оплаты: ${payment.service}`);
    }
};
