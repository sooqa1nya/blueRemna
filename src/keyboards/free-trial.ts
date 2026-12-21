import { InlineKeyboard } from 'gramio';
import { backToMainMenuKeyboard, supportKeyboard } from './main.js';
import { connectHelpKeyboard } from './help.js';


export const freeTrialInfoKeyboard = new InlineKeyboard()
    .columns(1)
    .text('Активировать подписку', 'free_trial', { style: 'success', icon_custom_emoji_id: '5280852871015869270' })
    .combine(connectHelpKeyboard)
    .combine(supportKeyboard)
    .combine(backToMainMenuKeyboard);
