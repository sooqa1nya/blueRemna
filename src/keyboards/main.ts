import { InlineKeyboard } from 'gramio';
import { getUserSub } from '../database/user_sub.js';
import { allPlansData } from './sub-payment.js';


export const policyKeyboard = new InlineKeyboard()
    .text('Ознакомлен', 'accept_policy', { style: 'success', icon_custom_emoji_id: '5282937545062136804' });

export const mainMenuKeyboard = async (free_trial: boolean, userId: number) => {
    const [userSub] = await getUserSub(userId);
    return new InlineKeyboard()
        .addIf(!free_trial, InlineKeyboard.text('Пробный период', 'free_trial_info', { style: 'success', icon_custom_emoji_id: '5280852871015869270' }))
        .row()
        .addIf(!userSub, InlineKeyboard.text('Купить подписку', 'sub_buy', { icon_custom_emoji_id: '5280994261339253981' }))
        .addIf(!!userSub, InlineKeyboard.text('Продлить подписку', allPlansData.pack({ planId: Number(userSub?.sub_plan_id ?? 0) }), { icon_custom_emoji_id: '5280994261339253981' }))
        .row()
        .addIf(!!userSub, InlineKeyboard.text('Моя подписка', 'user_sub', { icon_custom_emoji_id: '5280688652941310229' }))
        .row()
        .text('Информация', 'about_us', { icon_custom_emoji_id: '5283087654169128239' })
        .text('Помощь', 'help', { icon_custom_emoji_id: '5280506082471488358' })
        .row()
        .text('Партнерская программа', 'affiliate_program', { icon_custom_emoji_id: '5280692209174229924' });
};

export const backToMainMenuKeyboard = new InlineKeyboard()
    .text('Главное меню', 'main_menu', { icon_custom_emoji_id: '5280996567736691822' });

export const sendMainMenuKeyboard = new InlineKeyboard()
    .text('Главное меню', 'main_menu_send', { icon_custom_emoji_id: '5280996567736691822' });

export const supportKeyboard = new InlineKeyboard()
    .url('Поддержка', `https://t.me/${process.env.SUPPORT_USERNAME as string}`, { style: 'primary', icon_custom_emoji_id: '5280778108520146173' });

export const supportMenuKeyboard = new InlineKeyboard()
    .combine(supportKeyboard)
    .row()
    .combine(backToMainMenuKeyboard);