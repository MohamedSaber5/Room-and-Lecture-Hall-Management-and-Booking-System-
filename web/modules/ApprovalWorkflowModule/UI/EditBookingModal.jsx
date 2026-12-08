import { useState, useEffect } from 'react';
import { api, emitDataChange, subscribeResource } from '../../SharedModule/Data/api';
import { getHourOptions } from '../../BookingAndConflictModule/Logic/useBookingForm';

const REGULAR_SLOTS = [
  { from: '08:30', to: '10:10', label: 'المحاضرة الأولى (08:30 - 10:10)' },
  { from: '10:30', to: '12:10', label: 'المحاضرة الثانية (10:30 - 12:10)' },
  { from: '12:30', to: '14:10', label: 'المحاضرة الثالثة (12:30 - 14:10)' },
  { from: '14:30', to: '16:10', label: 'المحاضرة الرابعة (14:30 - 16:10)' },
  { from: '16:30', to: '18:10', label: 'المحاضرة الخامسة (16:30 - 18:10)' },
  { from: '18:30', to: '20:10', label: 'المحاضرة السادسة (18:30 - 20:10)' },
  { from: '20:30', to: '22:10', label: 'المحاضرة السابعة (20:30 - 22:10)' },
  { from: '22:30', to: '00:10', label: 'المحاضرة الثامنة (22:30 - 00:10)' },
];

const RAMADAN_SLOTS = [
  { from: '09:30', to: '10:25', label: 'الفترة الأولى (09:30 - 10:25)' },
  { from: '10:30', to: '11:25', label: 'الفترة الثانية (10:30 - 11:25)' },
  { from: '11:30', to: '12:25', label: 'الفترة الثالثة (11:30 - 12:25)' },
  { from: '12:30', to: '13:25', label: 'الفترة الرابعة (12:30 - 13:25)' },
  { from: '13:30', to: '14:25', label: 'الفترة الخامسة (13:30 - 14:25)' },
  { from: '14:30', to: '15:30', label: 'الفترة السادسة (14:30 - 15:30)' },
];

export default function EditBookingModal({ booking, isOpen, onClose, onUpdate }) {
  const [formData, setFormData] = useState({
    date: '',
    timeFrom: '',
    timeTo: '',
    purpose: '',
    reqMic: false,
    reqMicQty: 1,
    reqLaptop: false,
    reqVideoConf: false,
    reqOther: false,
    reqOtherDetails: '',
    roomId: '',
    roomType: ''
  });
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isRamadanMode, setIsRamadanMode] = useState(false);

  useEffect(() => {
    if (booking) {
      setFormData({
        date: booking.date || '',
        timeFrom: booking.timeFrom || '',
        timeTo: booking.timeTo || '',
        purpose: booking.purpose || '',
        reqMic: booking.reqMic || false,
        reqMicQty: booking.reqMicQty || 1,
        reqLaptop: booking.reqLaptop || false,
        reqVideoConf: booking.reqVideoConf || false,
        reqOther: booking.reqOther || false,
        reqOtherDetails: booking.reqOtherDetails || '',
        roomId: booking.roomId || '',
        roomType: booking.roomType || 'multi'
      });
    }

    const fetchRooms = async () => {
      const data = await api.get('/rooms?type=multi');
      setRooms(data);
    };
    fetchRooms();

    // 3. Listen to system settings (Ramadan Mode)
    const settingsUnsubscribe = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => {
        if (data) setIsRamadanMode(!!data.isRamadanMode);
      },
      15000
    );

    return () => settingsUnsubscribe();
  }, [booking]);

  const currentSlots = isRamadanMode ? RAMADAN_SLOTS : REGULAR_SLOTS;
  const hourOptions = getHourOptions(isRamadanMode);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (booking.roomType === 'multi' || formData.roomType === 'multi') {
      if (formData.timeTo <= formData.timeFrom) {
        alert('وقت النهاية يجب أن يكون بعد وقت البداية.');
        return;
      }
      if (isRamadanMode && formData.timeTo > '16:00') {
        alert('عفواً، أقصى وقت للحجز في رمضان للقاعات متعددة الأغراض هو الساعة 4:00 مساءً.');
        return;
      }
    }

    setLoading(true);
    try {
      // 1. Update the booking
      await api.patch(`/bookings/${encodeURIComponent(booking.id)}`, {
        ...formData,
        modifiedBy: 'branch_manager',
        modifiedAt: new Date().toISOString()
      });

      // 2. Create notification for the user
      await api.post('/notifications', {
        userId: booking.userId,
        title: 'تعديل على حجز القاعة',
        message: `تم إجراء تعديل على حجز القاعة (${formData.roomId}) الخاص بك من قبل مدير الفرع.`,
        bookingId: booking.id,
        type: 'system_alert',
        isRead: false
      });

      // 3. Create VIP notification for admin
      const admins = await api.get('/users?roles=admin,super_admin');
      const notifyTasks = admins.map(aDoc => api.post('/notifications', {
           userId: aDoc.id,
           title: 'تعديل على حجز متعدد الإغراض',
           message: `قام مدير الفرع بتعديل بيانات حجز القاعة (${formData.roomId}) الخاص بـ ${booking.responsibleName}`,
           type: 'vip_alert',
           bookingId: booking.id,
           isRead: false
      }));
      await Promise.all(notifyTasks);

      emitDataChange('bookings');
      emitDataChange('notifications');

      alert('تم تعديل الحجز وإرسال إشعار للمسؤول');
      onUpdate();
      onClose();
    } catch (err) {
      console.error(err);
      alert('حدث خطأ أثناء التعديل');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 rtl" dir="rtl">
      <div className="bg-surface-container-lowest rounded-3xl w-full max-w-2xl shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-300 border border-surface-container-high">
        {/* Header Style */}
        <div className="bg-gradient-to-r from-primary to-primary-container p-6 text-white flex justify-between items-center">
          <div>
            <h3 className="text-2xl font-headline font-bold">تعديل تفاصيل الحجز</h3>
            <p className="text-white/80 text-sm mt-1">تعديل بيانات الحجز رقم: {booking.id.slice(0,8)}...</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-full transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 max-h-[75vh] overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Room Selection */}
            <div className="col-span-1 md:col-span-2 space-y-2">
              <label className="block text-sm font-bold text-on-surface-variant">تغيير القاعة</label>
              <select 
                name="roomId" 
                value={formData.roomId} 
                onChange={handleChange}
                className="w-full bg-surface-container-high rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary appearance-none border-none"
              >
                {rooms.map(r => (
                  <option key={r.id} value={r.id}>{r.roomNumber} (سعة: {r.capacity})</option>
                ))}
              </select>
            </div>

            {/* Date and Time */}
            <div className="col-span-1 space-y-2">
              <label className="block text-sm font-bold text-on-surface-variant">التاريخ</label>
              <input type="date" name="date" value={formData.date} onChange={handleChange} className="w-full bg-surface-container-high rounded-xl px-4 py-3 border-none" required />
            </div>

            <div className="col-span-1 space-y-2">
              <label className="block text-sm font-bold text-on-surface-variant">اختيار الفترة الزمنية</label>
              <div className="flex gap-4">
                <select 
                  name="timeFrom"
                  className="w-full bg-surface-container-high rounded-xl px-4 py-3 border-none appearance-none cursor-pointer flex-1"
                  value={formData.timeFrom}
                  onChange={handleChange}
                  required
                >
                  <option value="">من الساعة...</option>
                  {hourOptions.map((opt, i) => i < hourOptions.length - 1 && (
                    <option key={`from-${opt.value}`} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <select 
                  name="timeTo"
                  className="w-full bg-surface-container-high rounded-xl px-4 py-3 border-none appearance-none cursor-pointer flex-1"
                  value={formData.timeTo}
                  onChange={handleChange}
                  required
                >
                  <option value="">إلى الساعة...</option>
                  {hourOptions.map((opt, i) => i > 0 && (
                    <option 
                       key={`to-${opt.value}`} 
                       value={opt.value}
                       disabled={formData.timeFrom && parseInt(opt.value.split(':')[0]) <= parseInt(formData.timeFrom.split(':')[0])}
                    >
                       {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Purpose */}
            <div className="col-span-1 md:col-span-2 space-y-2">
              <label className="block text-sm font-bold text-on-surface-variant">الغرض من الاستخدام</label>
              <textarea 
                name="purpose" 
                value={formData.purpose} 
                onChange={handleChange} 
                rows="3" 
                className="w-full bg-surface-container-high rounded-xl px-4 py-3 border-none resize-none" 
                required
              />
            </div>

            {/* Tech Requirements */}
            <div className="col-span-1 md:col-span-2">
              <label className="block text-sm font-bold text-on-surface-variant mb-4">التجهيزات والمتطلبات</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:bg-surface-container transition-colors">
                  <input type="checkbox" name="reqLaptop" checked={formData.reqLaptop} onChange={handleChange} className="w-5 h-5 text-primary rounded" />
                  <span className="text-sm font-medium">جهاز حاسب آلي</span>
                </label>
                <label className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:bg-surface-container transition-colors">
                  <input type="checkbox" name="reqVideoConf" checked={formData.reqVideoConf} onChange={handleChange} className="w-5 h-5 text-primary rounded" />
                  <span className="text-sm font-medium">Video Conference</span>
                </label>
                <div className="col-span-full flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3 border rounded-xl">
                  <label className="flex items-center gap-3 cursor-pointer flex-1">
                    <input type="checkbox" name="reqMic" checked={formData.reqMic} onChange={handleChange} className="w-5 h-5 text-primary rounded" />
                    <span className="text-sm font-medium">ميكروفونات متحركة</span>
                  </label>
                  {formData.reqMic && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold">العدد:</span>
                      <input type="number" name="reqMicQty" min="1" max="10" value={formData.reqMicQty} onChange={handleChange} className="w-16 bg-surface-container-high rounded px-2 py-1 text-center" />
                    </div>
                  )}
                </div>
                <div className="col-span-full flex flex-col gap-3 p-3 border rounded-xl">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" name="reqOther" checked={formData.reqOther} onChange={handleChange} className="w-5 h-5 text-primary rounded" />
                    <span className="text-sm font-medium">متطلبات أخرى</span>
                  </label>
                  {formData.reqOther && (
                    <textarea 
                      name="reqOtherDetails"
                      value={formData.reqOtherDetails}
                      onChange={handleChange}
                      required={formData.reqOther}
                      rows="2"
                      className="w-full bg-surface-container-high rounded-xl px-4 py-3 border-none resize-none mt-2" 
                      placeholder="يرجى كتابة المتطلبات الأخرى بالتفصيل هنا..." 
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 flex gap-4 border-t pt-6">
            <button 
              type="submit" 
              disabled={loading}
              className="flex-1 bg-primary text-white rounded-xl py-3 font-bold hover:scale-[1.02] transition-transform shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <span className="animate-spin material-symbols-outlined">sync</span> : <span className="material-symbols-outlined">save</span>}
              حفظ التعديلات وإرسال إشعار
            </button>
            <button 
              type="button" 
              onClick={onClose}
              className="px-8 bg-surface-container-highest text-on-surface rounded-xl py-3 font-bold hover:bg-outline-variant/30 transition-colors"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
