import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FileText, Plus, Upload, DollarSign, Calendar, CheckCircle, XCircle, MapPin, User, Receipt, Building, Loader2, Eye, Edit, Trash2, Image as ImageIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

interface ExpenseClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  category: string;
  amount: number;
  description: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  receipts: string[];
  reportingManagerId?: string;
  reportingManager?: {
    id: string;
    official?: {
      firstName: string;
      lastName: string;
    };
  };
  fromDate?: string;
  toDate?: string;
  location?: string;
  currency: string;
  billNumber?: string;
  percentageOfOfficialUse: number;
  vendor?: string;
  comment?: string;
  createdAt?: string;
  expensePaid?: {
    id: string;
    bills: string[];
    createdAt: string;
    updatedAt: string;
  };
}

interface UserOption {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: string;
  employee?: {
    id: string;
    official?: {
      firstName: string;
      lastName: string;
    };
  };
}

const Expenses: React.FC = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isPaidModalOpen, setIsPaidModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<ExpenseClaim | null>(null);
  const [paidBills, setPaidBills] = useState<string[]>([]);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [employeeDetails, setEmployeeDetails] = useState<any>(null);
  const [userDetails, setUserDetails] = useState<any>(null);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [expenseClaims, setExpenseClaims] = useState<ExpenseClaim[]>([]);
  const [myClaims, setMyClaims] = useState<ExpenseClaim[]>([]);
  const [approvalClaims, setApprovalClaims] = useState<ExpenseClaim[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Tab state management
  const searchParams = new URLSearchParams(location.search);
  const urlTab = searchParams.get('tab');
  const defaultTab = 'all-claims';
  const [activeTab, setActiveTab] = useState(urlTab || defaultTab);

  // Check if user can see approve tab and my claims tab
  const canApprove = user?.role === 'manager' || user?.role === 'global_admin';
  const isAdminOrManager = canApprove;

  // Keep active tab in sync with URL changes
  useEffect(() => {
    const nextTab = urlTab || defaultTab;
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  const onTabChange = (tab: string) => {
    setActiveTab(tab);
    const params = new URLSearchParams(location.search);
    params.set('tab', tab);
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  // Fetch employee and user details on mount
  useEffect(() => {
    const fetchInitialData = async () => {
      setIsLoading(true);
      try {
        const token = localStorage.getItem('hrms_token');
        if (!token) {
          toast({
            title: "Error",
            description: "Please log in to continue",
            variant: "destructive",
          });
          setIsLoading(false);
          return;
        }

        // Fetch current user details
        const userResponse = await fetch(`${API_URL}/auth/verify`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (userResponse.ok) {
          const { user: userData } = await userResponse.json();
          setUserDetails(userData);

          // Fetch employee details if user has employeeId
          if (userData.employeeId) {
            const employeeResponse = await fetch(`${API_URL}/employees/${userData.employeeId}`, {
              headers: {
                'Authorization': `Bearer ${token}`,
              },
            });

            if (employeeResponse.ok) {
              const { employee } = await employeeResponse.json();
              setEmployeeDetails(employee);
            }
          }

          // Fetch all users for reporting manager dropdown
          const usersResponse = await fetch(`${API_URL}/users`, {
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });

          if (usersResponse.ok) {
            const { users: usersData } = await usersResponse.json();
            // Filter out users with employee role
            const filteredUsers = usersData.filter((u: UserOption) => u.role !== 'employee');
            setUsers(filteredUsers);
          }

          // Fetch expense claims (all claims for admins/managers, own claims for employees)
          await fetchExpenseClaims(token);

          // Fetch my claims and approval claims if user is manager/admin
          // Wait for employee details to be set first
          if (isAdminOrManager) {
            // Fetch employee details if not already set
            if (!employeeDetails && userData.employeeId) {
              const employeeResponse = await fetch(`${API_URL}/employees/${userData.employeeId}`, {
                headers: {
                  'Authorization': `Bearer ${token}`,
                },
              });

              if (employeeResponse.ok) {
                const { employee } = await employeeResponse.json();
                setEmployeeDetails(employee);
                // Now fetch my claims with the employee ID
                if (employee?.id) {
                  await fetchMyClaims(token, employee.id);
                }
              }
            } else if (employeeDetails?.id) {
              await fetchMyClaims(token, employeeDetails.id);
            }
            await fetchApprovalClaims(token);
          }
        }
      } catch (error) {
        console.error('Error fetching initial data:', error);
        toast({
          title: "Error",
          description: "Failed to load data. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchInitialData();
  }, [isAdminOrManager, toast]);

  const fetchExpenseClaims = async (token: string) => {
    try {
      const response = await fetch(`${API_URL}/expense-claims`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const claims = await response.json();
        setExpenseClaims(claims);
      }
    } catch (error) {
      console.error('Error fetching expense claims:', error);
    }
  };

  const fetchMyClaims = async (token: string, employeeId?: string) => {
    try {
      // Use provided employeeId or get from state
      const empId = employeeId || employeeDetails?.id;
      if (!empId) {
        return;
      }

      const response = await fetch(`${API_URL}/expense-claims?employeeId=${empId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const claims = await response.json();
        setMyClaims(claims);
      }
    } catch (error) {
      console.error('Error fetching my claims:', error);
    }
  };

  const fetchApprovalClaims = async (token: string) => {
    try {
      const response = await fetch(`${API_URL}/expense-claims/by-reporting-manager`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const claims = await response.json();
        setApprovalClaims(claims);
      }
    } catch (error) {
      console.error('Error fetching approval claims:', error);
    }
  };

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [reportingManagerId, setReportingManagerId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expenseLocation, setExpenseLocation] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [billNumber, setBillNumber] = useState('');
  const [percentageOfOfficialUse, setPercentageOfOfficialUse] = useState('100');
  const [vendor, setVendor] = useState('');
  const [comment, setComment] = useState('');
  const [receipts, setReceipts] = useState<string[]>([]);

  const expenseCategories = ['Travel', 'Meals', 'Office Supplies', 'Software', 'Training', 'Marketing', 'Other'];
  const currencies = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Validate required fields
    if (!amount || !category || !description || !reportingManagerId || !fromDate || !toDate || !expenseLocation || !billNumber || !percentageOfOfficialUse || !vendor) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    try {
      const token = localStorage.getItem('hrms_token');
      if (!token) {
        toast({
          title: "Error",
          description: "Please log in to continue",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      // Get the selected reporting manager's employee ID
      const selectedUser = users.find(u => u.id === reportingManagerId);
      if (!selectedUser) {
        console.error('Selected user not found in users array:', reportingManagerId, users);
        toast({
          title: "Error",
          description: "Please select a reporting manager",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      // Check if the selected user has an employee record
      if (!selectedUser.employee?.id) {
        console.error('Selected user does not have employee record:', selectedUser);
        toast({
          title: "Error",
          description: "Selected reporting manager does not have an employee record. Please contact HR.",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      // Use the employee id directly from the selected user's employee relation
      const reportingManagerEmployeeId = selectedUser.employee.id;
      console.log('Submitting expense claim with reportingManagerId:', reportingManagerEmployeeId);

      // Submit or update expense claim
      const url = isEditMode && selectedExpense 
        ? `${API_URL}/expense-claims/${selectedExpense.id}`
        : `${API_URL}/expense-claims`;
      
      const method = isEditMode ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          category: category.toLowerCase(),
          amount: parseFloat(amount),
          description,
          receipts: receipts.length > 0 ? receipts : [],
          reportingManagerId: reportingManagerEmployeeId,
          fromDate,
          toDate,
          location: expenseLocation,
          currency,
          billNumber,
          percentageOfOfficialUse: parseFloat(percentageOfOfficialUse),
          vendor,
          comment: comment || undefined,
        }),
      });

      if (response.ok) {
        toast({
          title: isEditMode ? "Expense Claim Updated" : "Expense Claim Submitted",
          description: isEditMode 
            ? "Your expense claim has been updated successfully."
            : "Your expense claim has been submitted for approval.",
        });
        resetForm();
        setIsFormOpen(false);
        setIsEditMode(false);
        setSelectedExpense(null);
        // Refresh expense claims
        await fetchExpenseClaims(token);
        if (isAdminOrManager) {
          await fetchMyClaims(token);
          await fetchApprovalClaims(token);
        }
      } else {
        const errorData = await response.json();
        console.error('Expense claim submission error:', errorData);
        toast({
          title: "Error",
          description: errorData.error || "Failed to submit expense claim",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Error submitting expense claim:', error);
      toast({
        title: "Error",
        description: "Failed to submit expense claim. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (claimId: string, status: 'approved' | 'rejected' | 'paid') => {
    try {
      const token = localStorage.getItem('hrms_token');
      if (!token) {
        toast({
          title: "Error",
          description: "Please log in to continue",
          variant: "destructive",
        });
        return;
      }

      const response = await fetch(`${API_URL}/expense-claims/${claimId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        toast({
          title: "Success",
          description: `Expense claim ${status} successfully.`,
        });
        // Refresh claims
        await fetchExpenseClaims(token);
        if (isAdminOrManager) {
          await fetchMyClaims(token);
          await fetchApprovalClaims(token);
        }
      } else {
        const error = await response.json();
        toast({
          title: "Error",
          description: error.error || "Failed to update expense claim status",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Error updating expense claim status:', error);
      toast({
        title: "Error",
        description: "Failed to update expense claim status. Please try again.",
        variant: "destructive",
      });
    }
  };

  const resetForm = () => {
    setAmount('');
    setCategory('');
    setDescription('');
    setReportingManagerId('');
    setFromDate('');
    setToDate('');
    setExpenseLocation('');
    setCurrency('INR');
    setBillNumber('');
    setPercentageOfOfficialUse('100');
    setVendor('');
    setComment('');
    setReceipts([]);
  };

  const openForm = () => {
    setIsEditMode(false);
    setSelectedExpense(null);
    resetForm();
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setIsEditMode(false);
    setSelectedExpense(null);
    resetForm();
  };

  const handleViewExpense = (expense: ExpenseClaim) => {
    setSelectedExpense(expense);
    setIsViewModalOpen(true);
  };

  const handleEditExpense = (expense: ExpenseClaim) => {
    if (expense.status !== 'pending') {
      toast({
        title: "Cannot Edit",
        description: "Only pending expense claims can be edited.",
        variant: "destructive",
      });
      return;
    }
    setSelectedExpense(expense);
    setIsEditMode(true);
    // Populate form with expense data
    setAmount(expense.amount.toString());
    setCategory(expense.category);
    setDescription(expense.description);
    // Find the user ID that corresponds to the reporting manager employee ID
    const reportingManagerUser = users.find(u => u.employee?.id === expense.reportingManagerId);
    setReportingManagerId(reportingManagerUser?.id || '');
    setFromDate(expense.fromDate ? new Date(expense.fromDate).toISOString().split('T')[0] : '');
    setToDate(expense.toDate ? new Date(expense.toDate).toISOString().split('T')[0] : '');
    setExpenseLocation(expense.location || '');
    setCurrency(expense.currency);
    setBillNumber(expense.billNumber || '');
    setPercentageOfOfficialUse(expense.percentageOfOfficialUse.toString());
    setVendor(expense.vendor || '');
    setComment(expense.comment || '');
    setReceipts(expense.receipts || []);
    setIsFormOpen(true);
  };

  const handleMarkAsPaid = async (expense: ExpenseClaim) => {
    setSelectedExpense(expense);
    setPaidBills(expense.expensePaid?.bills || []);
    setIsPaidModalOpen(true);
  };

  const handleSubmitPaid = async () => {
    if (!selectedExpense || paidBills.length === 0) {
      toast({
        title: "Validation Error",
        description: "Please upload at least one bill.",
        variant: "destructive",
      });
      return;
    }

    setIsMarkingPaid(true);
    try {
      const token = localStorage.getItem('hrms_token');
      if (!token) {
        toast({
          title: "Error",
          description: "Please log in to continue",
          variant: "destructive",
        });
        setIsMarkingPaid(false);
        return;
      }

      const response = await fetch(`${API_URL}/expense-claims/${selectedExpense.id}/mark-paid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ bills: paidBills }),
      });

      if (response.ok) {
        toast({
          title: "Success",
          description: "Expense claim marked as paid successfully.",
        });
        setIsPaidModalOpen(false);
        setSelectedExpense(null);
        setPaidBills([]);
        // Refresh claims
        await fetchExpenseClaims(token);
        if (isAdminOrManager) {
          await fetchMyClaims(token);
          await fetchApprovalClaims(token);
        }
      } else {
        const errorData = await response.json();
        toast({
          title: "Error",
          description: errorData.error || "Failed to mark expense claim as paid",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Error marking expense as paid:', error);
      toast({
        title: "Error",
        description: "Failed to mark expense claim as paid. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsMarkingPaid(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!confirm('Are you sure you want to delete this expense claim? This action cannot be undone.')) {
      return;
    }

    setIsDeleting(true);
    try {
      const token = localStorage.getItem('hrms_token');
      if (!token) {
        toast({
          title: "Error",
          description: "Please log in to continue",
          variant: "destructive",
        });
        setIsDeleting(false);
        return;
      }

      const response = await fetch(`${API_URL}/expense-claims/${expenseId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok || response.status === 204) {
        toast({
          title: "Success",
          description: "Expense claim deleted successfully.",
        });
        // Refresh claims
        await fetchExpenseClaims(token);
        if (isAdminOrManager) {
          await fetchMyClaims(token);
          await fetchApprovalClaims(token);
        }
      } else {
        const error = await response.json();
        toast({
          title: "Error",
          description: error.error || "Failed to delete expense claim",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Error deleting expense claim:', error);
      toast({
        title: "Error",
        description: "Failed to delete expense claim. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const getReportingManagerName = (claim: ExpenseClaim) => {
    if (claim.reportingManager?.official) {
      return `${claim.reportingManager.official.firstName} ${claim.reportingManager.official.lastName}`.trim();
    }
    return 'Unknown Manager';
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString();
    } catch {
      return dateString;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6 animate-fade-in">
      <div className="flex flex-col space-y-4 md:flex-row md:items-center md:justify-between md:space-y-0">
        <div className="flex-1">
          <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">Expense Management</h1>
          <p className="text-sm md:text-base text-muted-foreground mt-1 md:mt-2">Submit and track your expense claims</p>
        </div>
        <Button onClick={openForm} className="w-full sm:w-auto text-sm font-semibold">
          <Plus className="h-4 w-4 mr-2" />
          <span className="hidden sm:inline">New Expense</span>
          <span className="sm:hidden">New</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <DollarSign className="h-5 w-5 text-primary" />
              <div>
                <div className="text-sm text-muted-foreground">Total Submitted</div>
                <div className="text-xl font-bold">
                  {expenseClaims.reduce((sum, claim) => sum + claim.amount, 0).toFixed(2)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <CheckCircle className="h-5 w-5 text-success" />
              <div>
                <div className="text-sm text-muted-foreground">Approved</div>
                <div className="text-xl font-bold">
                  {expenseClaims.filter(c => c.status === 'approved' || c.status === 'paid').reduce((sum, claim) => sum + claim.amount, 0).toFixed(2)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Calendar className="h-5 w-5 text-warning" />
              <div>
                <div className="text-sm text-muted-foreground">Pending</div>
                <div className="text-xl font-bold">
                  {expenseClaims.filter(c => c.status === 'pending').reduce((sum, claim) => sum + claim.amount, 0).toFixed(2)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <XCircle className="h-5 w-5 text-destructive" />
              <div>
                <div className="text-sm text-muted-foreground">Rejected</div>
                <div className="text-xl font-bold">
                  {expenseClaims.filter(c => c.status === 'rejected').reduce((sum, claim) => sum + claim.amount, 0).toFixed(2)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={onTabChange} className="space-y-4">
        <TabsList className={isAdminOrManager ? 'grid w-full grid-cols-3' : 'w-full'}>
          <TabsTrigger value="all-claims">{isAdminOrManager ? 'All Claims' : 'My Claims'}</TabsTrigger>
          {isAdminOrManager && <TabsTrigger value="my-claims">My Claims</TabsTrigger>}
          {isAdminOrManager && <TabsTrigger value="approve">Approve Claims</TabsTrigger>}
        </TabsList>

        <TabsContent value="all-claims">
          <Card>
            <CardHeader>
              <CardTitle>{isAdminOrManager ? 'All Expense Claims' : 'My Expense Claims'}</CardTitle>
              <CardDescription>
                {isAdminOrManager ? 'View all expense claims in the system' : 'Track the status of your submitted expense claims'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {expenseClaims.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No expense claims found
                  </div>
                ) : (
                  expenseClaims.map((expense) => (
                    <div key={expense.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex flex-col space-y-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
                        <div className="flex items-center space-x-4">
                          <div className="p-2 rounded-lg bg-primary/10 flex-shrink-0">
                            <FileText className="h-5 w-5 text-primary" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-medium truncate">{expense.description}</div>
                            <div className="text-sm text-muted-foreground">
                              {expense.category} • {formatDate(expense.createdAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:flex-col sm:items-end sm:space-y-2 sm:justify-start">
                          <div className="font-medium text-sm sm:text-base">{expense.currency} {expense.amount.toFixed(2)}</div>
                          <div className="flex items-center space-x-2">
                            <Badge variant={
                              expense.status === 'approved' || expense.status === 'paid' ? 'default' :
                              expense.status === 'rejected' ? 'destructive' :
                              'secondary'
                            } className="text-xs sm:text-sm">
                              {expense.status}
                            </Badge>
                            <div className="flex space-x-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleViewExpense(expense)}
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {expense.status === 'pending' && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleEditExpense(expense)}
                                    className="h-8 w-8 p-0"
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleDeleteExpense(expense.id)}
                                    disabled={isDeleting}
                                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      {/* Additional claim details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 text-sm text-muted-foreground">
                        <div>
                          <span className="font-medium">Manager:</span> {getReportingManagerName(expense)}
                        </div>
                        <div>
                          <span className="font-medium">Bill:</span> {expense.billNumber || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">Location:</span> {expense.location || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">Vendor:</span> {expense.vendor || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">From:</span> {formatDate(expense.fromDate)}
                        </div>
                        <div>
                          <span className="font-medium">To:</span> {formatDate(expense.toDate)}
                        </div>
                        <div>
                          <span className="font-medium">Official Use:</span> {expense.percentageOfOfficialUse}%
                        </div>
                        {expense.comment && (
                          <div className="col-span-2 md:col-span-4">
                            <span className="font-medium">Comment:</span> {expense.comment}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isAdminOrManager && (
          <TabsContent value="approve">
            <Card>
              <CardHeader>
                <CardTitle>Pending Approvals</CardTitle>
                <CardDescription>
                  Expense claims requiring your approval
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {approvalClaims.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No pending approvals
                    </div>
                  ) : (
                    approvalClaims.map((expense) => (
                      <div key={expense.id} className="border rounded-lg p-4 space-y-3">
                        <div className="flex flex-col space-y-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
                          <div className="flex items-center space-x-4 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-medium flex-shrink-0">
                              {expense.employeeName.split(' ').map(n => n[0]).join('').toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium truncate">{expense.employeeName}</div>
                              <div className="text-sm text-muted-foreground truncate">{expense.description}</div>
                              <div className="text-sm text-muted-foreground">
                                {expense.category} • {formatDate(expense.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col space-y-2 sm:flex-row sm:items-center sm:space-y-0 sm:space-x-4">
                            <div className="text-left sm:text-right sm:mr-4">
                              <div className="font-medium text-sm sm:text-base">{expense.currency} {expense.amount.toFixed(2)}</div>
                            </div>
                            <div className="flex space-x-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleViewExpense(expense)}
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button 
                                size="sm" 
                                className="bg-success hover:bg-success/90 flex-1 sm:flex-initial"
                                onClick={() => handleStatusChange(expense.id, 'approved')}
                              >
                                <CheckCircle className="h-4 w-4 mr-1" />
                                <span className="hidden sm:inline">Approve</span>
                                <span className="sm:hidden">Approve</span>
                              </Button>
                              <Button 
                                size="sm" 
                                variant="destructive" 
                                className="flex-1 sm:flex-initial"
                                onClick={() => handleStatusChange(expense.id, 'rejected')}
                              >
                                <XCircle className="h-4 w-4 mr-1" />
                                <span className="hidden sm:inline">Reject</span>
                                <span className="sm:hidden">Reject</span>
                              </Button>
                            </div>
                          </div>
                        </div>
                        
                        {/* Additional claim details for approval */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 text-sm text-muted-foreground">
                          <div>
                            <span className="font-medium">Bill:</span> {expense.billNumber || 'N/A'}
                          </div>
                          <div>
                            <span className="font-medium">Location:</span> {expense.location || 'N/A'}
                          </div>
                          <div>
                            <span className="font-medium">Vendor:</span> {expense.vendor || 'N/A'}
                          </div>
                          <div>
                            <span className="font-medium">From:</span> {formatDate(expense.fromDate)}
                          </div>
                          <div>
                            <span className="font-medium">To:</span> {formatDate(expense.toDate)}
                          </div>
                          <div>
                            <span className="font-medium">Official Use:</span> {expense.percentageOfOfficialUse}%
                          </div>
                          {expense.comment && (
                            <div className="col-span-2 md:col-span-4">
                              <span className="font-medium">Comment:</span> {expense.comment}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* View Expense Claim Modal */}
      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4">
          <DialogHeader>
            <DialogTitle>Expense Claim Details</DialogTitle>
            <DialogDescription>
              View complete details of the expense claim
            </DialogDescription>
          </DialogHeader>
          {selectedExpense && (
            <div className="space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Amount</Label>
                    <div className="text-lg font-semibold">{selectedExpense.currency} {selectedExpense.amount.toFixed(2)}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Category</Label>
                    <div className="text-lg font-semibold capitalize">{selectedExpense.category}</div>
                  </div>
                  <div className="md:col-span-2">
                    <Label className="text-muted-foreground">Description</Label>
                    <div className="text-base">{selectedExpense.description}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    <Badge variant={
                      selectedExpense.status === 'approved' || selectedExpense.status === 'paid' ? 'default' :
                      selectedExpense.status === 'rejected' ? 'destructive' :
                      'secondary'
                    }>
                      {selectedExpense.status}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Created At</Label>
                    <div className="text-base">{formatDate(selectedExpense.createdAt)}</div>
                  </div>
                </div>
              </div>

              {/* Claim Details */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Claim Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Reporting Manager</Label>
                    <div className="text-base">{getReportingManagerName(selectedExpense)}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Bill Number</Label>
                    <div className="text-base">{selectedExpense.billNumber || 'N/A'}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">From Date</Label>
                    <div className="text-base">{formatDate(selectedExpense.fromDate)}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">To Date</Label>
                    <div className="text-base">{formatDate(selectedExpense.toDate)}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Location</Label>
                    <div className="text-base">{selectedExpense.location || 'N/A'}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Currency</Label>
                    <div className="text-base">{selectedExpense.currency}</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Percentage of Official Use</Label>
                    <div className="text-base">{selectedExpense.percentageOfOfficialUse}%</div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Vendor</Label>
                    <div className="text-base">{selectedExpense.vendor || 'N/A'}</div>
                  </div>
                  {selectedExpense.comment && (
                    <div className="md:col-span-2">
                      <Label className="text-muted-foreground">Comment</Label>
                      <div className="text-base">{selectedExpense.comment}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Receipts */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Receipts</h3>
                {selectedExpense.receipts && selectedExpense.receipts.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedExpense.receipts.map((receipt, index) => (
                      <div key={index} className="border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <Label className="text-muted-foreground">Receipt {index + 1}</Label>
                          <a
                            href={receipt}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline text-sm"
                          >
                            View Full Size
                          </a>
                        </div>
                        <div className="relative w-full h-48 bg-muted rounded-lg overflow-hidden flex items-center justify-center">
                          <img
                            src={receipt}
                            alt={`Receipt ${index + 1}`}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              target.style.display = 'none';
                              const parent = target.parentElement;
                              if (parent && !parent.querySelector('.error-placeholder')) {
                                const placeholder = document.createElement('div');
                                placeholder.className = 'error-placeholder flex items-center justify-center h-full text-muted-foreground';
                                placeholder.innerHTML = '<svg class="h-12 w-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>';
                                parent.appendChild(placeholder);
                              }
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <ImageIcon className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No receipts uploaded</p>
                  </div>
                )}
              </div>

              {/* Paid Bills */}
              {selectedExpense.expensePaid && selectedExpense.expensePaid.bills.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Paid Bills</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedExpense.expensePaid.bills.map((bill, index) => (
                      <div key={index} className="border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <Label className="text-muted-foreground">Paid Bill {index + 1}</Label>
                          <a
                            href={bill}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline text-sm"
                          >
                            View Full Size
                          </a>
                        </div>
                        <div className="relative w-full h-48 bg-muted rounded-lg overflow-hidden flex items-center justify-center">
                          <img
                            src={bill}
                            alt={`Paid Bill ${index + 1}`}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              target.style.display = 'none';
                              const parent = target.parentElement;
                              if (parent && !parent.querySelector('.error-placeholder')) {
                                const placeholder = document.createElement('div');
                                placeholder.className = 'error-placeholder flex items-center justify-center h-full text-muted-foreground';
                                placeholder.innerHTML = '<svg class="h-12 w-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>';
                                parent.appendChild(placeholder);
                              }
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setIsViewModalOpen(false)}>
                  Close
                </Button>
                {selectedExpense.status === 'pending' && (
                  <>
                    <Button variant="outline" onClick={() => {
                      setIsViewModalOpen(false);
                      handleEditExpense(selectedExpense);
                    }}>
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Mark as Paid Modal */}
      <Dialog open={isPaidModalOpen} onOpenChange={setIsPaidModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto mx-4">
          <DialogHeader>
            <DialogTitle>Mark Expense as Paid</DialogTitle>
            <DialogDescription>
              Upload paid bills for this expense claim
            </DialogDescription>
          </DialogHeader>
          {selectedExpense && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label>Paid Bills *</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
                  <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-sm text-muted-foreground mb-2">
                    Drag and drop your paid bills or click to browse
                  </p>
                  <Button variant="outline" size="sm" type="button" onClick={() => {
                    // For now, we'll use a simple input. In production, you'd implement file upload
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.multiple = true;
                    input.accept = 'image/*,.pdf';
                    input.onchange = (e) => {
                      const files = (e.target as HTMLInputElement).files;
                      if (files) {
                        // In production, upload files to storage and get URLs
                        // For now, we'll just show a message
                        toast({
                          title: "File Upload",
                          description: "File upload functionality needs to be implemented. Please add file URLs manually for now.",
                        });
                      }
                    };
                    input.click();
                  }}>
                    Choose Files
                  </Button>
                </div>
                <div className="text-sm text-muted-foreground">
                  <p>Note: Please upload the paid bills. You can add multiple bill URLs separated by commas.</p>
                </div>
                <div className="space-y-2">
                  <Label>Bill URLs (comma-separated)</Label>
                  <Textarea
                    placeholder="Enter bill URLs separated by commas (e.g., https://example.com/bill1.jpg, https://example.com/bill2.pdf)"
                    value={paidBills.join(', ')}
                    onChange={(e) => {
                      const urls = e.target.value.split(',').map(url => url.trim()).filter(url => url.length > 0);
                      setPaidBills(urls);
                    }}
                    rows={4}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => {
                  setIsPaidModalOpen(false);
                  setSelectedExpense(null);
                  setPaidBills([]);
                }} disabled={isMarkingPaid}>
                  Cancel
                </Button>
                <Button onClick={handleSubmitPaid} disabled={isMarkingPaid || paidBills.length === 0}>
                  {isMarkingPaid ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Marking as Paid...
                    </>
                  ) : (
                    'Mark as Paid'
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* New Expense Claim Modal */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4">
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Expense Claim' : 'Submit New Expense Claim'}</DialogTitle>
            <DialogDescription>
              {isEditMode ? 'Update your expense claim details' : 'Submit a new expense claim for reimbursement with complete details'}
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Information */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Basic Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="amount">Amount *</Label>
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="category">Category *</Label>
                  <Select value={category} onValueChange={setCategory} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {expenseCategories.map(cat => (
                        <SelectItem key={cat} value={cat.toLowerCase()}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description *</Label>
                <Textarea
                  id="description"
                  placeholder="Describe your expense..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Claim Details */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Claim Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="reportingManager">
                    <User className="h-4 w-4 inline mr-2" />
                    Reporting Manager *
                  </Label>
                  <Select value={reportingManagerId} onValueChange={setReportingManagerId} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select manager" />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map(userOption => {
                        const displayName = userOption.employee?.official
                          ? `${userOption.employee.official.firstName} ${userOption.employee.official.lastName}`.trim()
                          : userOption.name;
                        return (
                          <SelectItem key={userOption.id} value={userOption.id}>{displayName}</SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="billNumber">
                    <Receipt className="h-4 w-4 inline mr-2" />
                    Bill Number *
                  </Label>
                  <Input
                    id="billNumber"
                    placeholder="Enter bill number"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="fromDate">From Date *</Label>
                  <Input
                    id="fromDate"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="toDate">To Date *</Label>
                  <Input
                    id="toDate"
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="location">
                    <MapPin className="h-4 w-4 inline mr-2" />
                    Location *
                  </Label>
                  <Input
                    id="location"
                    placeholder="Enter location"
                    value={expenseLocation}
                    onChange={(e) => setExpenseLocation(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="currency">Currency *</Label>
                  <Select value={currency} onValueChange={setCurrency} required>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.map(curr => (
                        <SelectItem key={curr} value={curr}>{curr}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="percentageOfOfficialUse">Percentage of Official Use *</Label>
                  <Input
                    id="percentageOfOfficialUse"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="100"
                    value={percentageOfOfficialUse}
                    onChange={(e) => setPercentageOfOfficialUse(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vendor">
                    <Building className="h-4 w-4 inline mr-2" />
                    Vendor *
                  </Label>
                  <Input
                    id="vendor"
                    placeholder="Enter vendor name"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="comment">Comment</Label>
                <Textarea
                  id="comment"
                  placeholder="Additional comments or notes..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            {/* Receipt Upload - Optional */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Receipt Upload</h3>
              <div className="space-y-2">
                <Label>Receipt Upload (Optional)</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
                  <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-sm text-muted-foreground mb-2">
                    Drag and drop your receipt or click to browse
                  </p>
                  <Button variant="outline" size="sm" type="button">
                    Choose File
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-col space-y-2 sm:flex-row sm:justify-end sm:space-y-0 sm:space-x-2">
              <Button type="button" variant="outline" onClick={closeForm} className="w-full sm:w-auto" disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">{isEditMode ? 'Update Expense Claim' : 'Submit Expense Claim'}</span>
                    <span className="sm:hidden">{isEditMode ? 'Update' : 'Submit'}</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Expenses;
