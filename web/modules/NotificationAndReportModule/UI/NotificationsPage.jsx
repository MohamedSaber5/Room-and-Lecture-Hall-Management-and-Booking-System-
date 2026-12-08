import { useState, useEffect } from 'react';
import { api, emitDataChange, subscribeResource } from '../../SharedModule/Data/api';
import { useAuth } from '../../AuthAndRBACModule/Logic/AuthContext';

export default function NotificationsPage() {
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;

    const unsubscribe = subscribeResource(
      'notifications',
      () => api.get(`/notifications?userId=${encodeURIComponent(currentUser.uid)}`),
      (data) => {
        const sorted = [...data].sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeB - timeA;
        });
        setNotifications(sorted.map((n) => ({ ...n, read: Boolean(n.read ?? n.isRead) })));
        setLoading(false);
      },
      8000
    );

    return () => unsubscribe();
  }, [currentUser]);

  const markAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${encodeURIComponent(id)}`, { read: true, isRead: true });
      emitDataChange('notifications');
    } catch (err) {
      console.error(err);
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/mark-all-read', { userId: currentUser?.uid });
      emitDataChange('notifications');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto rtl" dir="rtl">
      <div className="flex justify-between items-center mb-10">
        <div>
          <h1 className="text-4xl font-headline font-bold text-primary">الإشعارات</h1>
          <p className="text-on-surface-variant mt-2 text-lg">متابعة تحديثات طلبات الحجز الخاصة بك</p>
        </div>
        {notifications.some(n => !n.read) && (
          <button 
            onClick={markAllRead}
            className="text-sm font-bold text-primary hover:bg-primary/5 px-4 py-2 rounded-xl transition-colors border border-primary/20"
          >
            تحديد الكل كمقروء
          </button>
        )}
      </div>

      <div className="space-y-4">
        {notifications.map(notification => (
          <div 
            key={notification.id} 
            className={`p-6 rounded-2xl border transition-all flex items-start gap-4 ${notification.read ? 'bg-surface border-surface-container-high' : 'bg-primary/5 border-primary/20 shadow-sm'}`}
            onClick={() => !notification.read && markAsRead(notification.id)}
          >
            <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${notification.type === 'modification' ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary'}`}>
              <span className="material-symbols-outlined">
                {notification.type === 'modification' ? 'edit_notifications' : 'info'}
              </span>
            </div>
            
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <h3 className={`font-bold text-lg ${notification.read ? 'text-on-surface' : 'text-primary'}`}>
                  {notification.message}
                </h3>
                <span className="text-[10px] text-on-surface-variant font-medium opacity-60">
                  {notification.createdAt ? new Date(notification.createdAt).toLocaleString('ar-EG') : ''}
                </span>
              </div>
              <p className="text-on-surface-variant mt-1 text-sm leading-relaxed">
                تم تحديث بيانات الحجز الخاص بك ليتوافق مع الجدول الزمني أو المتطلبات التشغيلية. يرجى مراجعة تفاصيل الحجز في لوحة التحكم.
              </p>
              {!notification.read && (
                <div className="mt-3 flex items-center gap-1 text-[10px] font-black text-secondary uppercase tracking-widest">
                   <div className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></div>
                   جديد
                </div>
              )}
            </div>
          </div>
        ))}

        {!loading && notifications.length === 0 && (
          <div className="py-32 text-center opacity-40 flex flex-col items-center gap-4">
             <span className="material-symbols-outlined text-7xl font-light">notifications_off</span>
             <p className="text-xl font-bold">لا يوجد أي إشعارات حالياً</p>
          </div>
        )}
      </div>
    </div>
  );
}
