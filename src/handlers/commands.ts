import { Composer } from 'gramio';
import { supportMenuKeyboard } from '../keyboards/main.js';
import { helpKeyboard } from '../keyboards/help.js';
import { subscriptionScreen } from '../utils/screens.js';
import { HELP_TEXT } from './help.js';


// Только в личных чатах: в группе /sub раскрыл бы ключ подписки
export const commands = new Composer({ name: 'commands' })
    .command('sub', async context => {
        if (context.chat.type !== 'private' || !context.hasFrom()) return;
        const { text, reply_markup } = await subscriptionScreen(context.from.id);
        await context.send(text, { parse_mode: 'HTML', reply_markup });
    })
    .command('help', async context => {
        if (context.chat.type !== 'private') return;
        await context.send(HELP_TEXT, { parse_mode: 'HTML', reply_markup: helpKeyboard() });
    })
    .command('support', async context => {
        if (context.chat.type !== 'private' || !context.hasFrom()) return;
        await context.send(`💬 Напишите в поддержку и укажите ваш ID: <code>${context.from.id}</code>`, {
            parse_mode: 'HTML',
            reply_markup: supportMenuKeyboard
        });
    });
