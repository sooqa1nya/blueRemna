import { InlineKeyboard } from 'gramio';
import { backToMainMenuKeyboard } from './main.js';

export const refKeyboard = () => {
    return new InlineKeyboard()
        .switchToChat('Пригласить друга', undefined, { style: 'primary', icon_custom_emoji_id: '5280810535523236773' })
        .combine(backToMainMenuKeyboard)
        .columns(1);
};