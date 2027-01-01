import { ButtonOptions, InlineKeyboard } from 'gramio';
import { backToMainMenuKeyboard } from './main.js';

export const copyLinkKeyboard = (url: string) => {
    return new InlineKeyboard()
        .copy('Скопировать', url, { style: 'success' });
};

export const webAppKeyboard = (text: string, url: string) => {
    return new InlineKeyboard()
        .webApp(text, url, { style: 'primary' });
};

export const copyAndMenuKeyboard = (url: string) => {
    return new InlineKeyboard()
        .combine(copyLinkKeyboard(url))
        .row()
        .combine(backToMainMenuKeyboard);
};

// Кнопки после выдачи подписки
export const connectKeyboard = new InlineKeyboard()
    .text('Подключиться', 'connect', { style: 'success' })
    .row()
    .text('Моя подписка', 'user_sub')
    .row()
    .text('Главное меню', 'main_menu', { icon_custom_emoji_id: '5280996567736691822' });

export const urlKeyboard = (text: string, url: string, params?: ButtonOptions) => {
    return new InlineKeyboard()
        .url(text, url, params);
};

export const emptyButtonKeyboard = (text: string) => {
    return new InlineKeyboard()
        .text(text, '__empty_button');
};

export const importHappKeyboard = (subUrl: string) => {
    const happUrl = subUrl.replace(/https:\/\/(\w+)/, 'https://happ');
    return new InlineKeyboard()
        .url('Подключить в Happ', happUrl, { style: 'success' });
};

export const backKeyboard = (callbackData: string, customName?: string, options?: ButtonOptions) =>
    new InlineKeyboard().text(customName ?? 'Назад', callbackData, { ...options, icon_custom_emoji_id: '5280996567736691822' });