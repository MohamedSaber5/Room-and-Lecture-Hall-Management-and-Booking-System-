import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../modules/SharedModule/UI/DashboardLayout';
import UserDashboard from '../modules/BookingAndConflictModule/UI/UserDashboard';
import AdminDashboard from '../modules/NotificationAndReportModule/UI/AdminDashboard';
import AdminRequests from '../modules/ApprovalWorkflowModule/UI/AdminRequests';
import LoginScreen from '../modules/AuthAndRBACModule/UI/LoginScreen';
import BookingForm from '../modules/BookingAndConflictModule/UI/BookingForm';
import NotificationsPage from '../modules/NotificationAndReportModule/UI/NotificationsPage';
import RoomManagement from '../modules/RoomAndScheduleModule/UI/RoomManagement';
import AdvancedRoomSearch from '../modules/RoomAndScheduleModule/UI/AdvancedRoomSearch';
import './index.css';

import BranchManagerDashboard from '../modules/ApprovalWorkflowModule/UI/BranchManagerDashboard';
import AdminStatistics from '../modules/NotificationAndReportModule/UI/AdminStatistics';
import AdminDelegation from '../modules/AuthAndRBACModule/UI/AdminDelegation';
import BranchManagerLogs from '../modules/SharedModule/UI/BranchManagerLogs';
import LectureScheduling from '../modules/RoomAndScheduleModule/UI/LectureScheduling';
import GroupSchedule from '../modules/RoomAndScheduleModule/UI/GroupSchedule';
import AdminEmployees from '../modules/AuthAndRBACModule/UI/AdminEmployees';
import { AuthProvider } from '../modules/AuthAndRBACModule/Logic/AuthContext';
import { PopupProvider } from '../modules/SharedModule/UI/PopupContext';
import RoleRouteGuard from '../modules/AuthAndRBACModule/UI/RoleRouteGuard';

function App() {
  return (
    <AuthProvider>
      <PopupProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LoginScreen />} />
            <Route path="/login" element={<LoginScreen />} />
            <Route path="/register" element={<Navigate to="/login" replace />} />
            
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={
                <RoleRouteGuard allowedRoles={['employee', 'secretary']}>
                  <UserDashboard />
                </RoleRouteGuard>
              } />
              <Route path="/admin" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <AdminDashboard />
                </RoleRouteGuard>
              } />
              <Route path="/admin/requests" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <AdminRequests />
                </RoleRouteGuard>
              } />
              <Route path="/admin/rooms" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <RoomManagement />
                </RoleRouteGuard>
              } />
              <Route path="/admin/rooms/search" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <AdvancedRoomSearch />
                </RoleRouteGuard>
              } />
              <Route path="/admin/schedule" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <LectureScheduling />
                </RoleRouteGuard>
              } />
              <Route path="/admin/group-schedule" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin', 'branch_manager', 'secretary']}>
                  <GroupSchedule />
                </RoleRouteGuard>
              } />
              <Route path="/admin/statistics" element={
                <RoleRouteGuard allowedRoles={['branch_manager']}>
                  <AdminStatistics />
                </RoleRouteGuard>
              } />
              <Route path="/admin/delegation" element={
                <RoleRouteGuard allowedRoles={['admin']}>
                  <AdminDelegation />
                </RoleRouteGuard>
              } />
              <Route path="/admin/employees" element={
                <RoleRouteGuard allowedRoles={['admin', 'temp_admin']}>
                  <AdminEmployees />
                </RoleRouteGuard>
              } />
              <Route path="/branch_manager" element={
                <RoleRouteGuard allowedRoles={['branch_manager']}>
                  <BranchManagerDashboard />
                </RoleRouteGuard>
              } />
              <Route path="/branch_manager/logs" element={
                <RoleRouteGuard allowedRoles={['branch_manager']}>
                  <BranchManagerLogs />
                </RoleRouteGuard>
              } />
              <Route path="/booking" element={
                <RoleRouteGuard allowedRoles={['employee', 'secretary', 'admin', 'branch_manager', 'temp_admin']}>
                  <BookingForm />
                </RoleRouteGuard>
              } />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </PopupProvider>
    </AuthProvider>
  );
}

export default App;
