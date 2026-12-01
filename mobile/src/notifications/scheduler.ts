import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  listTasks,
  toggleLocalTaskStatusWithRepeat,
  upsertLocalTask,
} from '../database/dao';
import { atDayOffsetMs } from '../lib/dateUtils';
import type { Task } from '../types/models';

export const VESTA_REMINDER_CHANNEL = 'vesta-reminders';
export const VESTA_REMINDER_CATEGORY = 'vesta_task_reminder';

export const ACTION_COMPLETE = 'VESTA_COMPLETE';
export const ACTION_SNOOZE_1H = 'VESTA_SNOOZE_1H';
export const ACTION_SNOOZE_TOMORROW = 'VESTA_SNOOZE_TOMORROW';

let initialized = false;

export async function initVestaNotifications(): Promise<boolean> {
  if (initialized) return true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(VESTA_REMINDER_CHANNEL, {
      name: 'Vesta 任务提醒',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#ea580c',
    });
  }

  await Notifications.setNotificationCategoryAsync(VESTA_REMINDER_CATEGORY, [
    {
      identifier: ACTION_COMPLETE,
      buttonTitle: '完成',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_SNOOZE_1H,
      buttonTitle: '推迟 1 小时',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_SNOOZE_TOMORROW,
      buttonTitle: '推迟到明天',
      options: { opensAppToForeground: false },
    },
  ]);

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  initialized = finalStatus === 'granted';
  return initialized;
}

export async function reconcileTaskNotifications(tasks: Task[]): Promise<void> {
  try {
    const granted = await initVestaNotifications();
    if (!granted) return;

    await Notifications.cancelAllScheduledNotificationsAsync();

    const now = Date.now();
    const candidates = tasks
      .filter((t) => !t.is_deleted && t.status === 0)
      .map((t) => ({
        task: t,
        fireAt: t.reminder_time ?? t.due_date,
      }))
      .filter((item): item is { task: Task; fireAt: number } => item.fireAt !== null && item.fireAt > now + 5000)
      .sort((a, b) => a.fireAt - b.fireAt)
      .slice(0, 60);

    for (const { task, fireAt } of candidates) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: task.flagged ? '🔥 Vesta 星标提醒' : 'Vesta 任务提醒',
          body: task.content,
          categoryIdentifier: VESTA_REMINDER_CATEGORY,
          data: { taskId: task.id },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(fireAt),
          channelId: VESTA_REMINDER_CHANNEL,
        },
      });
    }
  } catch (err) {
    console.warn('[Vesta] Failed to reconcile local notifications:', err);
  }
}

export function subscribeNotificationActions(onDataMutated: () => void) {
  return Notifications.addNotificationResponseReceivedListener(async (response) => {
    const actionId = response.actionIdentifier;
    const taskId = response.notification.request.content.data?.taskId as string | undefined;
    if (!taskId) return;

    const allTasks = await listTasks();
    const target = allTasks.find((t) => t.id === taskId);
    if (!target) return;

    const now = Date.now();
    if (actionId === ACTION_COMPLETE) {
      await toggleLocalTaskStatusWithRepeat(target);
      onDataMutated();
    } else if (actionId === ACTION_SNOOZE_1H) {
      await upsertLocalTask(
        {
          ...target,
          reminder_time: now + 3600000,
          updated_at: now,
        },
        true
      );
      onDataMutated();
    } else if (actionId === ACTION_SNOOZE_TOMORROW) {
      const tomorrowMorning = atDayOffsetMs(1, 9);
      await upsertLocalTask(
        {
          ...target,
          defer_date: tomorrowMorning,
          reminder_time: tomorrowMorning,
          updated_at: now,
        },
        true
      );
      onDataMutated();
    }
  });
}
