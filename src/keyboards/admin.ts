import { CallbackData, InlineKeyboard } from 'gramio';
import { backKeyboard, copyLinkKeyboard, emptyButtonKeyboard } from './other.js';
import { TRAFFIC_PACKS } from '../utils/traffic-fields.js';
import { getAllOs } from '../database/operating_systems.js';
import { getVpnClientsByOs } from '../database/vpn_clients.js';


export const adminMenuKeyboard = async () => {
    return new InlineKeyboard()
        .columns(1)
        .text('Рассылка', 'broadcast_settings')
        .text('Статистика', 'admin_stats')
        .text('Профиль пользователя', 'admin_user_profile')
        .text('Создать рефку', 'ref_generate')
        .text('Изменить глобальную скидку', 'change_discount')
        .text('Клиенты', 'admin_clients');
};

export const backAdminMenuKeyboard = new InlineKeyboard()
    .combine(backKeyboard('a', 'Админ меню'));

export const checkMailingData = new CallbackData('check_mailing_data')
    .number('id');
export const startMailingData = new CallbackData('start_mailing_data')
    .number('id');
export const startActiveSubMailingData = new CallbackData('start_active_mailing')
    .number('id');
export const broadcastMenuKeyboard = (copyMessageId: number = 0) => {
    return new InlineKeyboard()
        .columns(1)
        .text('Изменить пост', 'change_post', { icon_custom_emoji_id: '5283008506511797213' })
        .addIf(!!copyMessageId, InlineKeyboard.text('Посмотреть пост', checkMailingData.pack({ id: copyMessageId }), { icon_custom_emoji_id: '5280532522290164266' }))
        .addIf(!!copyMessageId, InlineKeyboard.text('Рассылка по всем', startMailingData.pack({ id: copyMessageId }), { icon_custom_emoji_id: '5282758651084321326' }))
        .addIf(!!copyMessageId, InlineKeyboard.text('Рассылка по активным', startActiveSubMailingData.pack({ id: copyMessageId }), { icon_custom_emoji_id: '5283161686520410205' }))
        .combine(backAdminMenuKeyboard);
};

export const cancelMailingKeyboard = new InlineKeyboard()
    .text('Отмена', 'cancel_mailing', { style: 'danger' });

export const statsKeyboard = new InlineKeyboard()
    .columns(1)
    .text('Пользователи', 'general_stats', { icon_custom_emoji_id: '5280778108520146173' })
    .text('Платежи', 'a_payment_stats', { icon_custom_emoji_id: '5280954842129414223' })
    .text('По рефке', 'ref_stats', { icon_custom_emoji_id: '5280810535523236773' })
    .combine(backAdminMenuKeyboard);

export const retryRefStatsKeyboard = new InlineKeyboard()
    .columns(1)
    .text('Ввести реф. ссылку', 'ref_stats', { icon_custom_emoji_id: '5283008506511797213' })
    .combine(backAdminMenuKeyboard);

export const backRefKeyboard = new InlineKeyboard()
    .columns(1)
    .text('Статистика', 'admin_stats')
    .combine(backAdminMenuKeyboard);


export const backAUserProfileData = new CallbackData('back_a_u_profile')
    .string('i'); // user id
export const backAUserProfileKeyboard = (userId: string) => {
    return new InlineKeyboard()
        .combine(backKeyboard(backAUserProfileData.pack({ i: userId }), 'Пользователь'));
};

export const aChangeUserSaleData = new CallbackData('a_change_user_sale')
    .string('i'); // user id
export const aChangeUserRefBalanceData = new CallbackData('a_change_user_ref_b')
    .string('i'); // user id
export const aChangeUserRefProcData = new CallbackData('a_change_user_ref_p')
    .string('i'); // user id
export const aUserSubData = new CallbackData('a_user_sub')
    .string('i'); // user id
export const aStarsListData = new CallbackData('a_stars_list')
    .string('i'); // user id
export const aStarsInfoData = new CallbackData('a_stars_info')
    .number('id'); // payment id
export const aStarsAskData = new CallbackData('a_stars_ask')
    .number('id');
export const aStarsRefundData = new CallbackData('a_stars_refund')
    .number('id');

export const aUserProfileKeyboard = (userId: string | number) => {
    return new InlineKeyboard()
        .text('Реф. баланс', aChangeUserRefBalanceData.pack({ i: String(userId) }))
        .text('Реф. процент', aChangeUserRefProcData.pack({ i: String(userId) }))
        .row()
        .text('Скидка', aChangeUserSaleData.pack({ i: String(userId) }))
        .text('Подписка', aUserSubData.pack({ i: String(userId) }))
        .row()
        .text('Платежи Stars', aStarsListData.pack({ i: String(userId) }))
        .row()
        .combine(backAdminMenuKeyboard);
};

export const adminVpnClientsListData = new CallbackData('admin_vpn_client_os_id')
    .number('id'); // id os
export const adminListOsKeyboard = async () => {
    const os = await getAllOs();

    const keyboard = new InlineKeyboard();
    keyboard.columns(1);
    if (os.length) {
        for (const element of os) {
            keyboard.text(element.name, adminVpnClientsListData.pack({ id: element.id }), {
                style: element.button_style || undefined
            });
        }
    } else {
        keyboard.combine(emptyButtonKeyboard('🚫 Список пуст'));
    }

    keyboard.combine(backAdminMenuKeyboard);

    return keyboard;
};


export const adminVpnClientData = new CallbackData('admin_client_os_id')
    .number('os') // id os
    .number('id'); // id client
export const adminAddClientData = new CallbackData('add_client')
    .number('os'); // id os
export const adminlistVpnClientsKeyboard = async (osId: number) => {
    const vpnClients = await getVpnClientsByOs(osId);

    const keyboard = new InlineKeyboard();
    keyboard.columns(1);
    if (vpnClients.length) {
        for (const element of vpnClients) {
            keyboard.text(element.name, adminVpnClientData.pack({ os: osId, id: element.id }), {
                style: element.button_style || undefined
            });
        }
    } else {
        keyboard.combine(emptyButtonKeyboard('🚫 Список пуст'));
    }

    keyboard.text('Добавить', adminAddClientData.pack({ os: osId }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' });
    keyboard.combine(backKeyboard('admin_clients'));

    return keyboard;
};

export const changeClientPriorityData = new CallbackData('change_client_priority')
    .number('os') // id os
    .number('id') // id client
    .number('value'); // change value
export const deleteVpnClientData = new CallbackData('delete_client')
    .number('os') // id os
    .number('id'); // id client
export const nameVpnClientData = new CallbackData('new_client_name')
    .number('os') // id os
    .number('id'); // id client
export const linkVpnClientData = new CallbackData('new_client_link')
    .number('os') // id os
    .number('id'); // id client
export const chooseButtonStyleData = new CallbackData('choose_bs')
    .number('os') // id os
    .number('id'); // id client
export const adminVpnClientProfileKeyboard = async (osId: number, clientId: number) => {
    return new InlineKeyboard()
        .text('-1', changeClientPriorityData.pack({ os: osId, id: clientId, value: -1 }), { style: 'danger' }).text('+1', changeClientPriorityData.pack({ os: osId, id: clientId, value: 1 }), { style: 'success' }).row()
        .text('-5', changeClientPriorityData.pack({ os: osId, id: clientId, value: -5 }), { style: 'danger' }).text('+5', changeClientPriorityData.pack({ os: osId, id: clientId, value: 5 }), { style: 'success' }).row()
        .text('Название', nameVpnClientData.pack({ os: osId, id: clientId }))
        .text('Ссылка', linkVpnClientData.pack({ os: osId, id: clientId }))
        .text('Стиль', chooseButtonStyleData.pack({ os: osId, id: clientId }))
        .row()
        .text('Удалить', deleteVpnClientData.pack({ os: osId, id: clientId }), { style: 'danger' }).row()
        .combine(backKeyboard(adminVpnClientsListData.pack({ id: osId })));
};


export const newButtonStyleData = new CallbackData('set_bs')
    .number('os') // id os
    .number('id') // id client
    .string('style'); // button style
export const changeStyleButtonKeyboard = async (osId: number, clientId: number) => {
    return new InlineKeyboard()
        .columns(1)
        .text('success', newButtonStyleData.pack({ os: osId, id: clientId, style: 'success' }), { style: 'success' })
        .text('primary', newButtonStyleData.pack({ os: osId, id: clientId, style: 'primary' }), { style: 'primary' })
        .text('danger', newButtonStyleData.pack({ os: osId, id: clientId, style: 'danger' }), { style: 'danger' })
        .text('default', newButtonStyleData.pack({ os: osId, id: clientId, style: 'default' }))
        .row()
        .combine(backKeyboard(adminVpnClientData.pack({ os: osId, id: clientId })));
};

export const changeDeviceLimitData = new CallbackData('a_change_device_lim')
    .string('userId');
export const switchSubStatus = new CallbackData('a_switch_sub_status')
    .string('userId');
export const switchDeviceLimitData = new CallbackData('a_switch_device_lim')
    .string('userId')
    .boolean('l'); // device limit status 
export const changeSubDurationData = new CallbackData('a_change_sub_dur')
    .string('userId');
export const changeTgIdData = new CallbackData('a_change_tg')
    .string('userId');
export const changeDescriptionData = new CallbackData('a_change_description')
    .string('userId');
export const aResetTrafficData = new CallbackData('a_traffic_reset')
    .string('userId');
export const aTrafficPacksData = new CallbackData('a_traffic_packs')
    .string('userId');
export const aGrantTrafficData = new CallbackData('a_traffic_ask')
    .string('userId')
    .number('gb');
export const aConfirmTrafficData = new CallbackData('a_traffic_do')
    .string('userId')
    .number('gb'); // 0 - сброс трафика

export const aTrafficPacksKeyboard = (userId: string) => {
    const keyboard = new InlineKeyboard().columns(1);
    for (const gb of Object.keys(TRAFFIC_PACKS)) {
        keyboard.text(`+${gb} ГБ`, aGrantTrafficData.pack({ userId, gb: Number(gb) }), { style: 'primary' });
    }
    return keyboard.combine(backKeyboard(aUserSubData.pack({ i: userId })));
};

export const aConfirmTrafficKeyboard = (userId: string, gb: number) => new InlineKeyboard()
    .text('✅ Подтвердить', aConfirmTrafficData.pack({ userId, gb }), { style: 'success' }).row()
    .text('Отмена', aUserSubData.pack({ i: userId }));

export const aUserSubKeybard = (userId: string, deviceLimit: boolean, subUrl: string) => {
    return new InlineKeyboard()
        .text('ACTIVE/DISABLED', switchSubStatus.pack({ userId }), { style: 'danger' })
        .row()
        .combine(copyLinkKeyboard(subUrl))
        .webApp('Профиль', subUrl, { style: 'primary', icon_custom_emoji_id: '5280778108520146173' })
        .row()
        .text('Сбросить трафик', aResetTrafficData.pack({ userId }))
        .text('Выдать трафик', aTrafficPacksData.pack({ userId }))
        .row()
        .text('Дни', changeSubDurationData.pack({ userId }), { icon_custom_emoji_id: '5283128757006151955' })
        .text('Лимит устройств', changeDeviceLimitData.pack({ userId }), { icon_custom_emoji_id: '5280596985454309850' })
        .row()
        .text('Описание', changeDescriptionData.pack({ userId }), { icon_custom_emoji_id: '5280648903018985635' })
        .text((deviceLimit ? '🔴' : '🟢') + ' Доп устройства', switchDeviceLimitData.pack({ userId, l: deviceLimit }))
        .row()
        .text('Пользователь', backAUserProfileData.pack({ i: String(userId) }), { icon_custom_emoji_id: '5280996567736691822' });
};

export const aChangeDaysData = new CallbackData('a_change_sub_days')
    .string('userId') // sub profile id
    .number('d'); // +-days
export const aChangeDaysKeyboard = (userId: string) => {
    return new InlineKeyboard()
        .text('1', aChangeDaysData.pack({ userId, d: -1 }), { style: 'danger', icon_custom_emoji_id: '5283074249576199010' })
        .text('1', aChangeDaysData.pack({ userId, d: 1 }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' })
        .row()
        .text('3', aChangeDaysData.pack({ userId, d: -3 }), { style: 'danger', icon_custom_emoji_id: '5283074249576199010' })
        .text('3', aChangeDaysData.pack({ userId, d: 3 }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' })
        .row()
        .text('7', aChangeDaysData.pack({ userId, d: -7 }), { style: 'danger', icon_custom_emoji_id: '5283074249576199010' })
        .text('7', aChangeDaysData.pack({ userId, d: 7 }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' })
        .row()
        .text('30', aChangeDaysData.pack({ userId, d: -30 }), { style: 'danger', icon_custom_emoji_id: '5283074249576199010' })
        .text('30', aChangeDaysData.pack({ userId, d: 30 }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' })
        .row()
        .text('90', aChangeDaysData.pack({ userId, d: -90 }), { style: 'danger', icon_custom_emoji_id: '5283074249576199010' })
        .text('90', aChangeDaysData.pack({ userId, d: 90 }), { style: 'success', icon_custom_emoji_id: '5280783073502343727' })
        .row()
        .combine(backKeyboard(aUserSubData.pack({ i: userId })));
};