import { CallbackData, InlineKeyboard } from 'gramio';
import { sendMainMenuKeyboard } from './main.js';
import { finalPrice } from '../utils/final-price.js';
import { getPriceById, getPricesByPlan } from '../database/sub_prices.js';
import { getSubPlans } from '../database/sub_plans.js';
import { priceLabel } from '../utils/format.js';
import { backKeyboard } from './other.js';
import { getUserSub } from '../database/user_sub.js';


// Выбор тарифного плана
export const allPlansData = new CallbackData('all_plans')
    .number('planId');
export const allPlansKeyboard = async () => {
    const keyboard = new InlineKeyboard();
    const plans = await getSubPlans();

    plans.forEach((x) => {
        keyboard.text(x.name, allPlansData.pack({ planId: x.id })).row();
    });

    keyboard.combine(backKeyboard('main_menu'));

    return keyboard;
};

// Цены по тарифному плану (отображение со скидкой)
export const pricesData = new CallbackData('plan_prices')
    .number('priceId');
export const pricesKeyboard = async (planId: number, userSale: number, isSub?: boolean) => {
    const keyboard = new InlineKeyboard();
    const prices = await getPricesByPlan(planId);

    if (isSub) {
        keyboard.text('Сменить тариф', 'change_plan', { style: 'primary' }).row();
    }

    const updatedPrices = await Promise.all(
        prices.map(async (x) => ({
            ...x,
            amount: await finalPrice(x.amount, userSale),
        }))
    );

    updatedPrices.forEach(async (x) => {
        keyboard.text(priceLabel(x.months, x.amount), pricesData.pack({ priceId: x.id })).row();
    });

    if (!!isSub) {
        keyboard.combine(backKeyboard('main_menu'));
    } else {
        keyboard.combine(backKeyboard('sub_buy'));
    }

    return keyboard;
};

// Меню выбора платежной системы для оплаты
export const sbpPlategaData = new CallbackData('payment_platega')
    .number('priceId');
export const cryptoBotData = new CallbackData('payment_cb')
    .number('priceId');
export const starsData = new CallbackData('payment_stars')
    .number('priceId');
export const paymentRefBalanceData = new CallbackData('payment_bot')
    .number('priceId');
export const paymentServiceKeyboard = async (priceId: number, refBalance: string, userSale: number) => {
    const [price] = await getPriceById(priceId);

    const amount = Number(await finalPrice(price.amount, userSale));

    return new InlineKeyboard()
        .columns(1)
        .text('СБП', sbpPlategaData.pack({ priceId }), { icon_custom_emoji_id: '5447186509029452373' })
        .text('CryptoBot', cryptoBotData.pack({ priceId }), { icon_custom_emoji_id: '5361914370068613491' })
        .text('Stars', starsData.pack({ priceId }), { icon_custom_emoji_id: '5321485469249198987' })
        .addIf(Number(refBalance) >= amount, InlineKeyboard.text(`Баланс бота (${refBalance} ₽)`, paymentRefBalanceData.pack({ priceId }), { icon_custom_emoji_id: '5357080225463149588' }))
        .combine(backKeyboard(allPlansData.pack({ planId: Number(price.plan_id) })));
};


// Кнопки оплаты и проверки оплаты после создания счета
export const checkPaymentData = new CallbackData('check_payment')
    .number('paymentId'); // payment id
export const paymentInvoiceKeyboard = async (paymentId: number, invoiceUrl: string) => {
    return new InlineKeyboard()
        .url('Оплатить', invoiceUrl, { style: 'primary', icon_custom_emoji_id: '5280954842129414223' })
        .row()
        .text('Проверить оплату', checkPaymentData.pack({ paymentId: paymentId }), { style: 'success', icon_custom_emoji_id: '5280869260611073169' })
        .row()
        .combine(sendMainMenuKeyboard);
};

// Кнопка "Продлить подписку"
export const extendSubKeyboard = async (userId: string | number) => {
    const [userSub] = await getUserSub(userId);
    return new InlineKeyboard()
        .text(userSub.is_trial ? 'Выбрать тариф' : 'Продлить', userSub.is_trial ? 'sub_buy' : allPlansData.pack({ planId: Number(userSub.sub_plan_id) }), { icon_custom_emoji_id: '5280612808113829539' });
};