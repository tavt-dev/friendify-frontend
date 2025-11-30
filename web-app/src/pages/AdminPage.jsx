import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Card,
  Typography,
  Avatar,
  Button,
  TextField,
  InputAdornment,
  Grid,
  Chip,
  IconButton,
  Stack,
  Snackbar,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Checkbox,
  FormControlLabel,
  Tooltip,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import VisibilityIcon from "@mui/icons-material/Visibility";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import PersonIcon from "@mui/icons-material/Person";
import EmailIcon from "@mui/icons-material/Email";
import VerifiedIcon from "@mui/icons-material/Verified";
import CancelIcon from "@mui/icons-material/Cancel";
import { alpha } from "@mui/material/styles";
import PageLayout from "./PageLayout";
import { getAllUsers, getUserById, updateUser, deleteUser, getAllRoles } from "../services/userService";
import { useUser } from "../contexts/UserContext";
import { extractArrayFromResponse } from "../utils/apiHelper";
import { isAdmin as checkIsAdmin } from "../utils/roleHelper";

export default function AdminPage() {
  const navigate = useNavigate();
  const { user: currentUser, loading: userLoading } = useUser();
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [roles, setRoles] = useState([]);
  const [editFormData, setEditFormData] = useState({
    password: "",
    firstName: "",
    lastName: "",
    email: "",
    dob: "",
    roles: [],
  });

  const isAdmin = () => {
    return checkIsAdmin(currentUser);
  };

  useEffect(() => {
    if (userLoading) {
      return;
    }
    
    console.log('[AdminPage] Current user:', currentUser);
    console.log('[AdminPage] User roles:', currentUser?.roles);
    console.log('[AdminPage] Is admin?', checkIsAdmin(currentUser));
    
    if (!checkIsAdmin(currentUser)) {
      console.log('[AdminPage] User is not admin, redirecting...');
      setSnackbar({
        open: true,
        message: "Bạn không có quyền truy cập trang này.",
        severity: "error",
      });
      const timer = setTimeout(() => navigate("/"), 2000);
      return () => clearTimeout(timer);
    }

    loadData();
  }, [currentUser, userLoading, navigate]);

  useEffect(() => {
    filterUsers();
  }, [searchQuery, users]);

  const loadData = async () => {
    setLoading(true);
    try {
      await Promise.all([loadUsers(), loadRoles()]);
    } catch (error) {
      if (error.response?.status === 403 || error.response?.status === 401) {
        setSnackbar({
          open: true,
          message: "Bạn không có quyền truy cập.",
          severity: "error",
        });
        navigate("/");
      } else {
        setSnackbar({
          open: true,
          message: "Không thể tải dữ liệu. Vui lòng thử lại.",
          severity: "error",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const response = await getAllUsers();
      let usersList = [];
      
      if (response?.data?.result && Array.isArray(response.data.result)) {
        usersList = response.data.result;
      } else if (Array.isArray(response?.data)) {
        usersList = response.data;
      } else {
        const extracted = extractArrayFromResponse(response?.data || response);
        usersList = extracted.items || [];
      }
      
      setUsers(usersList);
    } catch (error) {
      console.error("Error loading users:", error);
      setUsers([]);
      throw error;
    }
  };

  const loadRoles = async () => {
    try {
      const response = await getAllRoles();
      let rolesList = [];
      
      if (response?.data?.result && Array.isArray(response.data.result)) {
        rolesList = response.data.result;
      } else if (Array.isArray(response?.data)) {
        rolesList = response.data;
      } else {
        const extracted = extractArrayFromResponse(response?.data || response);
        rolesList = extracted.items || [];
      }
      
      setRoles(rolesList);
    } catch (error) {
      console.error("Error loading roles:", error);
    }
  };

  const filterUsers = () => {
    if (!searchQuery.trim()) {
      setFilteredUsers(users);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = users.filter((user) => {
      const username = (user.username || "").toLowerCase();
      const email = (user.email || "").toLowerCase();
      const id = (user.id || "").toLowerCase();
      return username.includes(query) || email.includes(query) || id.includes(query);
    });
    setFilteredUsers(filtered);
  };

  const handleViewUser = async (userId) => {
    try {
      const response = await getUserById(userId);
      const userData = response?.data?.result || response?.data || response;
      setSelectedUser(userData);
      setViewDialogOpen(true);
    } catch (error) {
      setSnackbar({
        open: true,
        message: "Không thể tải thông tin user.",
        severity: "error",
      });
    }
  };

  const handleEditUser = (user) => {
    const userRoles = user.roles || [];
    const roleNames = userRoles.map(role => typeof role === 'string' ? role : role.name);
    
    setSelectedUser(user);
    setEditFormData({
      password: "",
      firstName: "",
      lastName: "",
      email: user.email || "",
      dob: "",
      roles: roleNames,
    });
    setEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!selectedUser) return;

    try {
      const updateData = {
        email: editFormData.email,
        roles: editFormData.roles,
      };

      if (editFormData.password) {
        updateData.password = editFormData.password;
      }

      if (editFormData.firstName) {
        updateData.firstName = editFormData.firstName;
      }
      if (editFormData.lastName) {
        updateData.lastName = editFormData.lastName;
      }
      if (editFormData.dob) {
        updateData.dob = editFormData.dob;
      }

      await updateUser(selectedUser.id, updateData);
      setSnackbar({
        open: true,
        message: "Cập nhật user thành công.",
        severity: "success",
      });
      setEditDialogOpen(false);
      loadUsers();
    } catch (error) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || "Không thể cập nhật user.",
        severity: "error",
      });
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;

    try {
      await deleteUser(selectedUser.id);
      setSnackbar({
        open: true,
        message: "Đã vô hiệu hóa user thành công.",
        severity: "success",
      });
      setDeleteDialogOpen(false);
      loadUsers();
    } catch (error) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || "Không thể vô hiệu hóa user.",
        severity: "error",
      });
    }
  };


  const handleRoleChange = (roleName) => {
    setEditFormData((prev) => {
      const currentRoles = prev.roles || [];
      if (currentRoles.includes(roleName)) {
        return { ...prev, roles: currentRoles.filter((r) => r !== roleName) };
      } else {
        return { ...prev, roles: [...currentRoles, roleName] };
      }
    });
  };

  const formatRoles = (userRoles) => {
    if (!userRoles || !Array.isArray(userRoles)) return "Không có";
    return userRoles.map(role => typeof role === 'string' ? role : role.name).join(", ");
  };

  if (userLoading) {
    return (
      <PageLayout>
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "50vh" }}>
          <CircularProgress />
        </Box>
      </PageLayout>
    );
  }

  if (!isAdmin()) {
    return (
      <PageLayout>
        <Box sx={{ p: 3, textAlign: "center" }}>
          <Typography variant="h6" color="error">
            Bạn không có quyền truy cập trang này.
          </Typography>
        </Box>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <Box sx={{ maxWidth: "1400px", mx: "auto", p: { xs: 2, md: 3 } }}>
        <Card
          sx={{
            p: 3,
            mb: 3,
            background: (theme) =>
              theme.palette.mode === "dark"
                ? `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.secondary.main, 0.1)} 100%)`
                : `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.05)} 0%, ${alpha(theme.palette.secondary.main, 0.05)} 100%)`,
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          <Stack direction="row" spacing={2} alignItems="center" mb={2}>
            <AdminPanelSettingsIcon sx={{ fontSize: 40, color: "primary.main" }} />
            <Box>
              <Typography variant="h4" fontWeight="bold">
                Quản Lý Người Dùng
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Quản lý tất cả người dùng trong hệ thống
              </Typography>
            </Box>
          </Stack>

          <TextField
            fullWidth
            placeholder="Tìm kiếm theo username, email hoặc ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            sx={{ mt: 2 }}
          />
        </Card>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Card sx={{ border: "1px solid", borderColor: "divider" }}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>ID</TableCell>
                    <TableCell>Username</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Email Verified</TableCell>
                    <TableCell>Roles</TableCell>
                    <TableCell align="right">Thao Tác</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                        <Typography color="text.secondary">
                          {searchQuery ? "Không tìm thấy user nào." : "Chưa có user nào."}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map((user) => (
                      <TableRow key={user.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                            {user.id?.substring(0, 8)}...
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <PersonIcon fontSize="small" color="action" />
                            <Typography>{user.username || "N/A"}</Typography>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <EmailIcon fontSize="small" color="action" />
                            <Typography>{user.email || "N/A"}</Typography>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          {user.emailVerified ? (
                            <Chip
                              icon={<VerifiedIcon />}
                              label="Đã xác thực"
                              color="success"
                              size="small"
                            />
                          ) : (
                            <Chip
                              icon={<CancelIcon />}
                              label="Chưa xác thực"
                              color="default"
                              size="small"
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" gap={0.5}>
                            {user.roles && Array.isArray(user.roles) && user.roles.length > 0 ? (
                              user.roles.map((role, idx) => {
                                const roleName = typeof role === 'string' ? role : role.name;
                                return (
                                  <Chip
                                    key={idx}
                                    label={roleName}
                                    size="small"
                                    color={roleName === "ADMIN" ? "error" : "primary"}
                                    variant="outlined"
                                  />
                                );
                              })
                            ) : (
                              <Typography variant="body2" color="text.secondary">
                                Không có
                              </Typography>
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={1} justifyContent="flex-end">
                            <Tooltip title="Xem chi tiết">
                              <IconButton
                                size="small"
                                onClick={() => handleViewUser(user.id)}
                                color="primary"
                              >
                                <VisibilityIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Chỉnh sửa">
                              <IconButton
                                size="small"
                                onClick={() => handleEditUser(user)}
                                color="primary"
                              >
                                <EditIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Vô hiệu hóa">
                              <IconButton
                                size="small"
                                onClick={() => {
                                  setSelectedUser(user);
                                  setDeleteDialogOpen(true);
                                }}
                                color="error"
                              >
                                <DeleteIcon />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )}

        <Dialog
          open={viewDialogOpen}
          onClose={() => setViewDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>Thông Tin User</DialogTitle>
          <DialogContent>
            {selectedUser && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    ID
                  </Typography>
                  <Typography variant="body1" sx={{ fontFamily: "monospace" }}>
                    {selectedUser.id}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Username
                  </Typography>
                  <Typography variant="body1">{selectedUser.username || "N/A"}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Email
                  </Typography>
                  <Typography variant="body1">{selectedUser.email || "N/A"}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Email Verified
                  </Typography>
                  <Typography variant="body1">
                    {selectedUser.emailVerified ? "Có" : "Không"}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Roles
                  </Typography>
                  <Typography variant="body1">{formatRoles(selectedUser.roles)}</Typography>
                </Box>
              </Stack>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setViewDialogOpen(false)}>Đóng</Button>
          </DialogActions>
        </Dialog>

        <Dialog
          open={editDialogOpen}
          onClose={() => setEditDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Chỉnh Sửa User</DialogTitle>
          <DialogContent>
            <Stack spacing={3} sx={{ mt: 1 }}>
              <TextField
                label="Email"
                value={editFormData.email}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, email: e.target.value })
                }
                fullWidth
              />
              <TextField
                label="Mật khẩu mới (để trống nếu không đổi)"
                type="password"
                value={editFormData.password}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, password: e.target.value })
                }
                fullWidth
              />
              <TextField
                label="First Name (tùy chọn)"
                value={editFormData.firstName}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, firstName: e.target.value })
                }
                fullWidth
              />
              <TextField
                label="Last Name (tùy chọn)"
                value={editFormData.lastName}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, lastName: e.target.value })
                }
                fullWidth
              />
              <TextField
                label="Date of Birth (tùy chọn, YYYY-MM-DD)"
                type="date"
                value={editFormData.dob}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, dob: e.target.value })
                }
                fullWidth
                InputLabelProps={{ shrink: true }}
              />
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Roles
                </Typography>
                <Stack spacing={1}>
                  {roles.length > 0 ? (
                    roles.map((role) => {
                      const roleName = typeof role === 'string' ? role : role.name;
                      return (
                        <FormControlLabel
                          key={roleName}
                          control={
                            <Checkbox
                              checked={editFormData.roles.includes(roleName)}
                              onChange={() => handleRoleChange(roleName)}
                            />
                          }
                          label={roleName}
                        />
                      );
                    })
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Đang tải roles...
                    </Typography>
                  )}
                </Stack>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleUpdateUser} variant="contained">
              Cập Nhật
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog
          open={deleteDialogOpen}
          onClose={() => setDeleteDialogOpen(false)}
        >
          <DialogTitle>Xác Nhận Vô Hiệu Hóa</DialogTitle>
          <DialogContent>
            <Typography>
              Bạn có chắc chắn muốn vô hiệu hóa user{" "}
              <strong>{selectedUser?.username || selectedUser?.id}</strong>? Hành động này sẽ
              vô hiệu hóa tài khoản (set isActive = false). User sẽ không thể đăng nhập cho đến khi được kích hoạt lại.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleDeleteUser} color="error" variant="contained">
              Vô Hiệu Hóa
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar
          open={snackbar.open}
          autoHideDuration={6000}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            onClose={() => setSnackbar({ ...snackbar, open: false })}
            severity={snackbar.severity}
            sx={{ width: "100%" }}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Box>
    </PageLayout>
  );
}

