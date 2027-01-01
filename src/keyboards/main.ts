import { InlineKeyboard } from 'gramio';


export const policyKeyboard = new InlineKeyboard()
    .text('Ознакомлен', 'accept_policy', { style: 'success', icon_custom_emoji_id: '5282937545062136804' });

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