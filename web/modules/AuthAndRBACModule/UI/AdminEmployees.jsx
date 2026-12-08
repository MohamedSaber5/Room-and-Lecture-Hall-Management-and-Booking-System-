import { useState, useEffect, useMemo } from 'react';
import { api, emitDataChange, subscribeResource } from '../../SharedModule/Data/api';
import { useAuth } from '../Logic/AuthContext';
import { usePopup } from '../../SharedModule/UI/PopupContext';

const ROLES = [
  { value: 'employee', label: 'موظف / أكاديمي', badge: 'bg-blue-100 text-blue-800 border-blue-200' },
  { value: 'secretary', label: 'سكرتير الكلية', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'branch_manager', label: 'مدير الفرع', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  { value: 'admin', label: 'مسؤول النظام', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'temp_admin', label: 'أدمن مؤقت', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  { value: 'student', label: 'طالب', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
];

const COLLEGES_LIST = [
  'كلية الهندسة والتكنولوجيا',
  'كلية الحاسبات وتكنولوجيا المعلومات',
  'كلية الآثار والتراث الحضاري',
  'كلية الإدارة والتكنولوجيا',
  'كلية النقل الدولي واللوجستيات',
];

export default function AdminEmployees() {
  const { currentUser } = useAuth();
  const { showAlert, showConfirm } = usePopup();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState({
    displayName: '',
    employeeId: '',
    role: 'employee',
    collegeName: '',
    password: '',
  });

  useEffect(() => {
    const unsub = subscribeResource(
      'users',
      () => api.get('/users'),
      (data) => {
        setUsers(data);
        setLoading(false);
      },
      10000
    );
    return () => unsub();
  }, []);

  const stats = useMemo(() => {
    return {
      total: users.length,
      employees: users.filter((u) => u.role === 'employee').length,
      secretaries: users.filter((u) => u.role === 'secretary').length,
      admins: users.filter((u) => ['admin', 'temp_admin', 'branch_manager'].includes(u.role)).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${u.displayName || ''} ${u.employeeId || ''} ${u.email || ''} ${u.collegeName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, roleFilter, searchQuery]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormData({
      displayName: '',
      employeeId: '',
      role: 'employee',
      collegeName: '',
      password: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setFormData({
      displayName: u.displayName || '',
      employeeId: u.employeeId || u.studentId || '',
      role: u.role || 'employee',
      collegeName: u.collegeName || '',
      password: '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.displayName.trim() || !formData.employeeId.trim()) {
      showAlert('يرجى إدخال الاسم الكامل والرقم الوظيفي', 'warning');
      return;
    }
    if (!editingUser && (!formData.password || formData.password.length < 6)) {
      showAlert('كلمة المرور مطلوبة ويجب أن تكون 6 أحرف على الأقل', 'warning');
      return;
    }
    if (editingUser && formData.password && formData.password.length < 6) {
      showAlert('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      if (editingUser) {
        const payload = {
          displayName: formData.displayName.trim(),
          employeeId: formData.employeeId.trim(),
          role: formData.role,
          collegeName: formData.role === 'secretary' ? formData.collegeName : (editingUser.collegeName || null),
        };
        if (formData.password.trim()) {
          payload.password = formData.password.trim();
        }
        await api.patch(`/users/${encodeURIComponent(editingUser.id)}`, payload);
        await api.post('/audit-logs', {
          actionBy: currentUser?.email || 'admin@aast.edu',
          actionByName: currentUser?.displayName || 'المسؤول العام',
          actionType: 'EDIT_USER',
          details: `تعديل بيانات المستخدم ${payload.displayName} (${payload.employeeId})`,
        });
        showAlert('تم تحديث بيانات الموظف بنجاح', 'success');
      } else {
        await api.post('/users', {
          displayName: formData.displayName.trim(),
          employeeId: formData.employeeId.trim(),
          role: formData.role,
          collegeName: formData.role === 'secretary' ? formData.collegeName : '',
          password: formData.password.trim(),
        });
        await api.post('/audit-logs', {
          actionBy: currentUser?.email || 'admin@aast.edu',
          actionByName: currentUser?.displayName || 'المسؤول العام',
          actionType: 'ADD_USER',
          details: `إضافة موظف جديد: ${formData.displayName.trim()} (${formData.employeeId.trim()}) بصلاحية ${formData.role}`,
        });
        showAlert('تم إضافة الموظف بنجاح! يمكنه تسجيل الدخول الآن', 'success');
      }

      emitDataChange('users');
      emitDataChange('audit_logs');
      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
      showAlert(err.message || 'حدث خطأ أثناء حفظ بيانات الموظف', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (u) => {
    if (u.id === currentUser?.uid) {
      showAlert('لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول', 'warning');
      return;
    }
    showConfirm(`هل أنت متأكد من حذف حساب "${u.displayName}" (${u.employeeId || u.email})؟`, async () => {
      try {
        await api.delete(`/users/${encodeURIComponent(u.id)}`);
        await api.post('/audit-logs', {
          actionBy: currentUser?.email || 'admin@aast.edu',
          actionByName: currentUser?.displayName || 'المسؤول العام',
          actionType: 'DELETE_USER',
          details: `حذف حساب المستخدم: ${u.displayName} (${u.employeeId || u.email})`,
        });
        emitDataChange('users');
        emitDataChange('audit_logs');
        showAlert('تم حذف الحساب بنجاح', 'info');
      } catch (err) {
        console.error(err);
        showAlert(err.message || 'تعذر حذف الحساب', 'error');
      }
    });
  };

  const getRoleMeta = (role) => ROLES.find((r) => r.value === role) || { label: role, badge: 'bg-slate-100 text-slate-700 border-slate-200' };

  return (
    <div className="rtl animate-in fade-in duration-500 pb-16" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-container text-white flex items-center justify-center shadow-md">
            <span className="material-symbols-outlined text-2xl">group_add</span>
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-headline font-black text-primary tracking-tight">
              إدارة الموظفين والحسابات
            </h1>
            <p className="text-on-surface-variant mt-1 text-base">
              إضافة وتعديل حسابات الموظفين والأدوار والصلاحيات (التسجيل الذاتي مغلق)
            </p>
          </div>
        </div>

        <button
          onClick={openAddModal}
          className="px-6 py-3 rounded-xl bg-gradient-to-br from-primary to-primary-container text-white font-bold shadow-md hover:scale-[1.02] transition-transform flex items-center gap-2"
        >
          <span className="material-symbols-outlined">person_add</span>
          إضافة موظف جديد
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-primary shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">إجمالي الحسابات</div>
            <div className="text-3xl font-headline font-black text-primary mt-1">{stats.total}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <span className="material-symbols-outlined">groups</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-blue-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">الموظفين الأكاديميين</div>
            <div className="text-3xl font-headline font-black text-blue-700 mt-1">{stats.employees}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <span className="material-symbols-outlined">badge</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-amber-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">السكرتارية</div>
            <div className="text-3xl font-headline font-black text-amber-700 mt-1">{stats.secretaries}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <span className="material-symbols-outlined">school</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-emerald-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">الإدارة والمدراء</div>
            <div className="text-3xl font-headline font-black text-emerald-700 mt-1">{stats.admins}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <span className="material-symbols-outlined">admin_panel_settings</span>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-surface-container-lowest rounded-3xl p-5 shadow-sm border border-surface-container-high mb-6 space-y-4">
        <div className="relative">
          <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم، الرقم الوظيفي، البريد الإلكتروني، أو الكلية..."
            className="w-full bg-surface-container-high border-none rounded-xl py-3 pr-12 pl-4 text-sm focus:ring-2 focus:ring-primary outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setRoleFilter('all')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${roleFilter === 'all' ? 'bg-primary text-white shadow-sm' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            الكل ({users.length})
          </button>
          {ROLES.filter((r) => r.value !== 'student').map((r) => (
            <button
              key={r.value}
              onClick={() => setRoleFilter(r.value)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${roleFilter === r.value ? 'bg-primary text-white shadow-sm' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-surface-container-lowest rounded-3xl border border-surface-container-high shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-on-surface-variant font-bold">جاري تحميل الحسابات...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-20 text-center text-on-surface-variant font-bold opacity-60">لا توجد حسابات مطابقة للبحث.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-surface-container text-primary font-bold">
                <tr>
                  <th className="p-4">الموظف</th>
                  <th className="p-4">الرقم الوظيفي</th>
                  <th className="p-4">البريد الإلكتروني</th>
                  <th className="p-4">الدور</th>
                  <th className="p-4">الكلية / الجهة</th>
                  <th className="p-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high">
                {filteredUsers.map((u) => {
                  const roleMeta = getRoleMeta(u.role);
                  const isSelf = u.id === currentUser?.uid;
                  return (
                    <tr key={u.id} className="hover:bg-surface-container/30 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center shrink-0">
                            {(u.displayName || 'U').charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold text-primary">
                              {u.displayName || '—'}
                              {isSelf && <span className="mr-2 text-[10px] bg-primary text-white px-2 py-0.5 rounded-full">أنت</span>}
                            </div>
                            <div className="text-[11px] text-on-surface-variant">
                              {u.createdAt ? new Date(u.createdAt).toLocaleDateString('ar-EG') : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 font-bold text-on-surface">{u.employeeId || u.studentId || '—'}</td>
                      <td className="p-4 text-on-surface-variant font-mono text-xs">{u.email || '—'}</td>
                      <td className="p-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold border ${roleMeta.badge}`}>
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-bold text-on-surface-variant">{u.collegeName || '—'}</td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(u)}
                            className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white text-xs font-bold transition-colors flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-base">edit</span>
                            تعديل
                          </button>
                          {!isSelf && (
                            <button
                              onClick={() => handleDelete(u)}
                              className="px-3 py-1.5 rounded-xl bg-error/10 text-error hover:bg-error hover:text-white text-xs font-bold transition-colors flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-base">delete</span>
                              حذف
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 rtl" dir="rtl">
          <div className="bg-surface-container-lowest rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border border-surface-container-high">
            <div className="bg-gradient-to-l from-primary to-primary-container text-white p-5 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined">{editingUser ? 'manage_accounts' : 'person_add'}</span>
                <h3 className="text-xl font-headline font-bold">
                  {editingUser ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}
                </h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-white/20 rounded-full">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-primary">الاسم الكامل</label>
                <input
                  type="text"
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  placeholder="مثال: د. أحمد محمود"
                  className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">الرقم الوظيفي (للدخول)</label>
                  <input
                    type="text"
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    placeholder="مثال: 12345"
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">الدور / الصلاحية</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
                  >
                    {ROLES.filter((r) => r.value !== 'student').map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {formData.role === 'secretary' && (
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">الكلية / الجهة</label>
                  <select
                    value={formData.collegeName}
                    onChange={(e) => setFormData({ ...formData, collegeName: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
                  >
                    <option value="">اختر الكلية...</option>
                    {COLLEGES_LIST.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-sm font-bold text-primary">
                  {editingUser ? 'كلمة المرور الجديدة (اتركها فارغة لعدم التغيير)' : 'كلمة المرور (6 أحرف على الأقل)'}
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-primary"
                  required={!editingUser}
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 bg-gradient-to-br from-primary to-primary-container text-white rounded-xl py-3 font-bold shadow-md hover:opacity-95 transition-opacity disabled:opacity-50"
                >
                  {isSaving ? 'جاري الحفظ...' : editingUser ? 'حفظ التعديلات' : 'إضافة الموظف'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-6 bg-surface-container-high rounded-xl py-3 font-bold"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
