import { Composer, InlineKeyboard, TelegramError } from 'gramio';
import { getLastStarsPayments, getPayment, lockPaymentForRefund, updatePaymentStatus } from '../../database/payment.js';
import type { IPayment } from '../../database/types.js';
import {
    aStarsAskData,
    aStarsInfoData,
    aStarsListData,
    aStarsRefundData,
    aUserProfileKeyboard,
    backAUserProfileData
} from '../../keyboards/admin.js';
import { backKeyboard } from '../../keyboards/other.js';
import { aUserProfileText } from '../../utils/text/a-user-profile-text.js';
import { safeEdit } from '../../utils/safe-edit.js';


const NOT_FOUND = '❌ Платёж не найден или деньги уже возвращены';

const formatDate = (value: Date | string) => new Date(value).toLocaleString('ru-RU');

// В базе хранится сумма в рублях, количество звёзд восстанавливается по коэффициенту
const starsCount = (payment: IPayment) => Math.round(Number(payment.amount) / Number(process.env.STARS_COEFFICIENT));

const paymentType = (payment: IPayment) => payment.traffic_gb
    ? `Трафик ${payment.traffic_gb} ГБ`
    : payment.months ? `Подписка ${payment.months} мес.` : 'Доп. устройства';

const findPaidStars = async (id: number) => {
    const [payment] = await getPayment(id);
    return payment && payment.service === 'Stars' && payment.status === 'paid' ? payment : undefined;
};

const paymentText = (payment: IPayment) => `<b>Платёж Stars</b>

Номер: <code>${payment.id}</code>
Пользователь: <code>${payment.user_id}</code>
Дата: <code>${formatDate(payment.payment_time)}</code>
Покупка: <code>${paymentType(payment)}</code>
Сумма: <code>≈${starsCount(payment)} Stars (${payment.amount}₽)</code>
ID транзакции: <code>${payment.payment_id}</code>`;

const showProfile = async (context: Parameters<typeof safeEdit>[0], userId: string | number, notice = '') =>
    safeEdit(context, notice + await aUserProfileText(userId), {
        parse_mode: 'HTML',
        reply_markup: aUserProfileKeyboard(userId)
    });

const backToList = (userId: string | number) => backKeyboard(aStarsListData.pack({ i: String(userId) }));

export const starsRefundAdmin = new Composer({ name: 'admin-stars-refund' })
    .callbackQuery(aStarsListData, async context => {
        const userId = context.queryData.i;
        const payments = await getLastStarsPayments(Number(userId));
        const back = backKeyboard(backAUserProfileData.pack({ i: userId }));

        if (!payments.length) {
            await context.answerCallbackQuery({ text: 'У пользователя нет платежей Stars', show_alert: true });
            return await showProfile(context, userId);
        }
        await context.answerCallbackQuery();

        const keyboard = new InlineKeyboard().columns(1);
        for (const payment of payments) {
            keyboard.text(`${formatDate(payment.payment_time)} · ${starsCount(payment)} ⭐`, aStarsInfoData.pack({ id: payment.id }));
        }

        await context.editText('⭐ Последние успешные платежи Stars', { reply_markup: keyboard.combine(back) });
    })

    .callbackQuery(aStarsInfoData, async context => {
        const payment = await findPaidStars(context.queryData.id);
        if (!payment) return await context.answerCallbackQuery(NOT_FOUND);
        await context.answerCallbackQuery();

        await context.editText(paymentText(payment), {
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboard()
                .text('Отменить платёж', aStarsAskData.pack({ id: payment.id }), { style: 'danger' })
                .row()
                .combine(backToList(payment.user_id))
        });
    })

    .callbackQuery(aStarsAskData, async context => {
        const payment = await findPaidStars(context.queryData.id);
        if (!payment) return await context.answerCallbackQuery(NOT_FOUND);
        await context.answerCallbackQuery();

        await context.editText(`${paymentText(payment)}

⚠️ <b>Вернуть звёзды пользователю?</b> Отменить это нельзя. Выданная услуга и реферальный бонус останутся.`, {
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboard()
                .text('✅ Подтвердить возврат', aStarsRefundData.pack({ id: payment.id }), { style: 'danger' })
                .row()
                .combine(backKeyboard(aStarsInfoData.pack({ id: payment.id })))
        });
    })

    .callbackQuery(aStarsRefundData, async context => {
        const payment = await findPaidStars(context.queryData.id);
        if (!payment || !await lockPaymentForRefund(payment.id)) {
            return await context.answerCallbackQuery(NOT_FOUND);
        }
        await context.answerCallbackQuery('⏳ Возвращаю...').catch(() => { });

        try {
            await context.bot.api.refundStarPayment({
                user_id: Number(payment.user_id),
                telegram_payment_charge_id: payment.payment_id
            });
        } catch (error) {
            // Возврат уже прошёл раньше, но ответ потерялся
            if (!(error instanceof TelegramError && /CHARGE_ALREADY_REFUNDED/i.test(error.message))) {
                console.error('[stars-refund]', payment.id, error);
                await updatePaymentStatus(payment.id, 'paid');
                await safeEdit(context, `❌ Не удалось вернуть платёж ${payment.id}. Попробуйте ещё раз.`, {
                    reply_markup: backToList(payment.user_id)
                });
                return;
            }
        }

        await updatePaymentStatus(payment.id, 'refunded');
        const done = `✅ Платёж ${payment.id} отменён, звёзды возвращены.`;
        // Возвращать больше нечего: сразу открываем профиль пользователя
        if ((await getLastStarsPayments(Number(payment.user_id))).length) {
            await safeEdit(context, done, { reply_markup: backToList(payment.user_id) });
        } else {
            await showProfile(context, payment.user_id, `${done}\n`);
        }

        await context.bot.api.sendMessage({
            chat_id: process.env.LOG_CHAT_ID!,
            text: `↩️ Возврат Stars\n\n- Пользователь: <code>${payment.user_id}</code>\n- Платёж: <code>${payment.id}</code>\n- Сумма: <code>${payment.amount}₽</code>\n- Админ: <code>${context.from.id}</code>`,
            parse_mode: 'HTML'
        }).catch(() => { });
        await context.bot.api.sendMessage({
            chat_id: Number(payment.user_id),
            text: `↩️ Вам возвращено ${starsCount(payment)} Stars.`
        }).catch(() => { });
    });
