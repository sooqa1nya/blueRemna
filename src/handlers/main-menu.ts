import { Composer } from 'gramio';
import { mainMenuScreen } from '../utils/screens.js';


export const mainMenu = new Composer({ name: 'mainMenu' })
    .callbackQuery('main_menu', async context => {
        const { text, reply_markup } = await mainMenuScreen(context.dbuser!);
        await context.editText(text, { parse_mode: 'HTML', reply_markup });
    })

    .callbackQuery('main_menu_send', async context => {
        const { text, reply_markup } = await mainMenuScreen(context.dbuser!);
        await context.send(text, { parse_mode: 'HTML', reply_markup });
    });
