import { API_BASE_URL } from '../../config';
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Loader2, DollarSign, Calendar, Download, Trash2, Settings2, ChevronDown, ChevronUp, User, Search, Wallet, Eye, ArrowLeft, Clock } from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import ExpenseManagement from './ExpenseManagement';

const PayrollManagement = () => {
    const [activeTab, setActiveTab] = useState('payroll');
    const [loading, setLoading] = useState(false);
    const [generatingCycle, setGeneratingCycle] = useState(null);
    const [payrolls, setPayrolls] = useState([]);
    const [expandedPayrollId, setExpandedPayrollId] = useState(null);
    const [detailPayrollId, setDetailPayrollId] = useState(null);
    const [previewPayrolls, setPreviewPayrolls] = useState(null);
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedGenerationDate, setSelectedGenerationDate] = useState('latest');
    const { can } = usePermissions();

    const openPayrollSummary = (id) => {
        setDetailPayrollId(id);
    };

    useEffect(() => {
        if (detailPayrollId) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, [detailPayrollId]);

    // Default to current month YYYY-MM
    const getCurrentMonth = () => {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        return `${year}-${month}`;
    };

    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
    const [selectedEmployeeId, setSelectedEmployeeId] = useState('All');
    const [selectedDepartment, setSelectedDepartment] = useState('All');
    const [employees, setEmployees] = useState([]);
    
    const departments = [...new Set(employees.map(e => e.department).filter(Boolean))];

    // Extract unique generation dates from payrolls and sort descending (newest first)
    const generationDates = [...new Set(payrolls.map(p => p.generationDate).filter(Boolean))]
        .sort((a, b) => b.localeCompare(a));

    useEffect(() => {
        setSelectedGenerationDate('latest'); // reset to auto-select on month change
        fetchPayrolls();
        fetchEmployees();
    }, [selectedMonth]);

    // Auto-select the latest generation date when payrolls are loaded
    useEffect(() => {
        if (generationDates.length > 0 && selectedGenerationDate === 'latest') {
            setSelectedGenerationDate(generationDates[0]);
        }
    }, [generationDates.join(',')]);

    const fetchEmployees = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/users`, {
                headers: { 'X-Role-Context': 'Admin' },
                credentials: 'include'
            });
            const data = await response.json();
            if (response.ok) {
                setEmployees(Array.isArray(data) ? data.filter(u => u.role !== 'Admin') : []);
            }
        } catch (error) {
            console.error('Error fetching employees:', error);
        }
    };

    const fetchPayrolls = async () => {
        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/payroll?month=${selectedMonth}`, {
                headers: { 'X-Role-Context': 'Admin' },
                credentials: 'include'
            });
            const data = await response.json();
            if (response.ok) {
                setPayrolls(data);
            }
        } catch (error) {
            console.error('Error fetching payrolls:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleGeneratePayroll = async (cycle, isCustom = false) => {
        if (isCustom && (!customStart || !customEnd)) {
            alert('Please select both start and end dates');
            return;
        }

        setGeneratingCycle(cycle || 'custom');
        try {
            const response = await fetch(`${API_BASE_URL}/payroll/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Role-Context': 'Admin'
                },
                credentials: 'include',
                body: JSON.stringify({ 
                    month: selectedMonth, 
                    userId: selectedEmployeeId !== 'All' ? selectedEmployeeId : undefined,
                    cycle: cycle,
                    customStart: isCustom ? customStart : undefined,
                    customEnd: isCustom ? customEnd : undefined,
                    preview: isCustom
                })
            });

            if (response.ok) {
                const result = await response.json();
                if (isCustom) {
                    setPreviewPayrolls(result.payrolls || []);
                    return;
                }
                // Refresh list
                fetchPayrolls();
                const cycleName = cycle === 15 ? '1st–15th' : cycle === 31 ? '16th–end of month' : `cycle till ${cycle}th`;
                alert(isCustom ? 'Custom range payroll generated!' : `Payroll generated successfully for ${cycleName}!`);
            } else {
                const data = await response.json();
                alert(data.message || 'Failed to generate payroll');
            }
        } catch (error) {
            console.error('Error generating payroll:', error);
            alert('Error connecting to server');
        } finally {
            setGeneratingCycle(null);
        }
    };

    const markAsPaid = async (payrollId) => {
        if (!window.confirm('Confirm Payment: Are you sure you want to mark this payroll as PAID? This action will finalize the record.')) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/payroll/${payrollId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Role-Context': 'Admin'
                },
                body: JSON.stringify({ status: 'Paid' }),
                credentials: 'include'
            });

            if (response.ok) {
                fetchPayrolls();
                alert('Success: Payroll has been marked as paid.');
            }
        } catch (error) {
            console.error('Error updating payroll status:', error);
            alert('Error: Could not update payment status.');
        }
    };

    const handleDeletePayroll = async (payrollId) => {
        if (!window.confirm('Are you sure you want to delete this payroll record?')) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/payroll/${payrollId}`, {
                method: 'DELETE',
                headers: {
                    'X-Role-Context': 'Admin'
                },
                credentials: 'include'
            });

            if (response.ok) {
                fetchPayrolls();
            } else {
                alert('Failed to delete payroll');
            }
        } catch (error) {
            console.error('Error deleting payroll:', error);
        }
    };

    const handleDeleteAllPayrolls = async () => {
        if (!window.confirm('CRITICAL: Are you sure you want to delete ALL payroll records? This action cannot be undone.')) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/payroll/delete-all`, {
                method: 'DELETE',
                headers: {
                    'X-Role-Context': 'Admin'
                },
                credentials: 'include'
            });

            if (response.ok) {
                fetchPayrolls();
                alert('All payroll records deleted successfully');
            } else {
                alert('Failed to delete all payrolls');
            }
        } catch (error) {
            console.error('Error deleting all payrolls:', error);
        }
    };

    const handleTestCron = async (date) => {
        if (!window.confirm(`Are you sure you want to trigger the automated email cron for date ${date}? This will send actual emails to admins.`)) return;
        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/payroll/test-cron`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Role-Context': 'Admin'
                },
                body: JSON.stringify({ date }),
                credentials: 'include'
            });

            if (response.ok) {
                alert(`Test cron for date ${date} triggered successfully and emails sent!`);
            } else {
                const data = await response.json();
                alert(data.message || data.error || 'Failed to trigger cron');
            }
        } catch (error) {
            console.error('Error triggering cron:', error);
            alert('Error connecting to server');
        } finally {
            setLoading(false);
        }
    };

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('en-PK', {
            style: 'currency',
            currency: 'PKR',
            minimumFractionDigits: 0
        }).format(amount);
    };

    const formatDuration = (minutes = 0) => {
        const value = Math.max(0, Number(minutes) || 0);
        const hours = Math.floor(value / 60);
        const mins = value % 60;
        return `${hours}h ${mins}m`;
    };

    const formatTime = (value) => value
        ? new Date(value).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' })
        : '—';

    const filteredPayrolls = payrolls.filter(p => {
        const emp = p.userId;
        const matchEmployee = selectedEmployeeId === 'All' || emp?._id === selectedEmployeeId;
        const matchDepartment = selectedDepartment === 'All' || emp?.department === selectedDepartment;
        const matchGenerationDate = !selectedGenerationDate || selectedGenerationDate === 'All'
            ? true
            : p.generationDate === selectedGenerationDate;
        
        let matchSearch = true;
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            const nameMatch = emp?.name?.toLowerCase().includes(term);
            const idMatch = emp?.employeeId?.toLowerCase().includes(term);
            matchSearch = nameMatch || idMatch;
        }

        return matchEmployee && matchDepartment && matchSearch && matchGenerationDate;
    });

    const toggleExpand = (id) => {
        if (expandedPayrollId === id) {
            setExpandedPayrollId(null);
        } else {
            setExpandedPayrollId(id);
        }
    };

    const detailPayroll = payrolls.find(p => p._id === detailPayrollId);

    if (previewPayrolls) {
        return <div className="min-h-screen bg-slate-50 p-4 md:p-8 print:bg-white print:p-0">
            <div className="mx-auto max-w-6xl space-y-6 print:max-w-none">
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <Button variant="outline" onClick={() => setPreviewPayrolls(null)}><ArrowLeft className="mr-2 h-4 w-4" /> Back to Payroll</Button>
                    <Button onClick={() => window.print()}><Download className="mr-2 h-4 w-4" /> Print Preview</Button>
                </div>
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm print:border-0 print:shadow-none">
                    <CardHeader><CardTitle>Unsaved Payroll Calculation</CardTitle><p className="text-sm text-slate-500">{customStart} to {customEnd} · {previewPayrolls.length} employee(s)</p></CardHeader>
                    <CardContent className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="p-3">Employee</th><th className="p-3">Payable days</th><th className="p-3">Absents</th><th className="p-3">Lates</th><th className="p-3">Overtime</th><th className="p-3 text-right">Deductions</th><th className="p-3 text-right">Net salary</th></tr></thead>
                            <tbody>{previewPayrolls.map(p => { const employee = p.userId && typeof p.userId === 'object' ? p.userId : null; return <tr className="border-b" key={p._id}><td className="p-3 font-semibold">{employee?.name || 'Employee'}{employee?.employeeId ? ` (${employee.employeeId})` : ''}</td><td className="p-3">{p.payableDays}</td><td className="p-3">{p.totalAbsents}</td><td className="p-3">{p.totalLates}</td><td className="p-3">{formatDuration(p.overtime?.minutes)}</td><td className="p-3 text-right">{formatCurrency(p.deductions?.totalDeduction || 0)}</td><td className="p-3 text-right font-bold">{formatCurrency(p.netSalary)}</td></tr>; })}</tbody>
                        </table>
                        {!previewPayrolls.length && <p className="py-10 text-center text-slate-500">No employees found for this date range.</p>}
                    </CardContent>
                </Card>
            </div>
        </div>;
    }

    if (detailPayroll) {
        const logs = [...(detailPayroll.attendanceLogs || [])].sort((a, b) => a.date.localeCompare(b.date));
        const summaryStats = [
            { label: 'Base salary', value: formatCurrency(detailPayroll.salary), color: 'text-slate-900', icon: DollarSign },
            { label: 'Net salary', value: formatCurrency(detailPayroll.netSalary), color: 'text-emerald-700', icon: Wallet },
            { label: 'Absent deductions', value: formatCurrency(detailPayroll.deductions?.absentDeduction || 0), color: 'text-rose-600', icon: Calendar },
            { label: 'Overtime worked', value: formatDuration(detailPayroll.overtime?.minutes), color: 'text-blue-700', icon: Clock }
        ];
        const tableHead = 'px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500';
        const tableCell = 'px-4 py-3.5 text-sm text-slate-700';

        return <div className="min-h-screen bg-slate-50 px-4 py-6 md:px-8 md:py-8">
            <div className="mx-auto max-w-7xl space-y-6">
                <Button variant="outline" onClick={() => setDetailPayrollId(null)} className="h-10 rounded-xl border-slate-200 bg-white px-4 shadow-sm hover:bg-slate-50">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back to Payroll
                </Button>

                <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-xl md:p-8">
                    <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-400/10 blur-3xl" />
                    <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end">
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-200"><Wallet className="h-4 w-4" /> Payroll details</div>
                            <div><h1 className="text-3xl font-black tracking-tight md:text-4xl">Salary Summary</h1><p className="mt-2 text-sm text-slate-300 md:text-base">{detailPayroll.userId?.name || 'Employee'}{detailPayroll.userId?.employeeId ? ` · ${detailPayroll.userId.employeeId}` : ''}</p></div>
                            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-200">
                                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{detailPayroll.calculationStartDate} – {detailPayroll.calculationEndDate}</span>
                                {detailPayroll.userId?.department && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{detailPayroll.userId.department}</span>}
                            </div>
                        </div>
                        <Badge variant={detailPayroll.status === 'Paid' ? 'success' : 'outline'} className={`w-fit px-4 py-2 text-sm ${detailPayroll.status !== 'Paid' ? 'border-amber-300/30 bg-amber-300/10 text-amber-200' : ''}`}>
                            {detailPayroll.status}
                        </Badge>
                    </div>
                </section>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {summaryStats.map(({ label, value, color, icon: Icon }) => <Card key={label} className="rounded-2xl border-slate-200/80 bg-white shadow-sm transition-shadow hover:shadow-md">
                        <CardContent className="flex items-center justify-between gap-4 p-5">
                            <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p><p className={`mt-2 text-xl font-black tracking-tight ${color}`}>{value}</p></div>
                            <div className="rounded-xl bg-slate-100 p-3 text-slate-600"><Icon className="h-5 w-5" /></div>
                        </CardContent>
                    </Card>)}
                </div>

                <Card className="overflow-hidden rounded-2xl border-slate-200/80 shadow-sm">
                    <CardHeader className="border-b border-slate-100 bg-white px-5 py-5 md:px-6">
                        <CardTitle className="text-lg font-extrabold text-slate-900">Daily salary calculation</CardTitle>
                        <p className="text-sm text-slate-500">Attendance results and pay adjustments for each day in this cycle.</p>
                    </CardHeader>
                    <CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left">
                        <thead className="bg-slate-50"><tr><th className={tableHead}>Date</th><th className={tableHead}>Result</th><th className={tableHead}>Worked</th><th className={`${tableHead} text-right`}>Earned</th><th className={`${tableHead} text-right`}>Deduction</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">{(detailPayroll.dailyBreakdown || []).map((day, i) => <tr className="transition-colors hover:bg-slate-50/80" key={`${day.date}-${i}`}>
                            <td className={`${tableCell} whitespace-nowrap font-semibold`}>{day.date}</td>
                            <td className={tableCell}><span className={`inline-flex max-w-[320px] rounded-full px-2.5 py-1 text-xs font-semibold ${day.status?.toLowerCase().includes('absent') || day.status?.toLowerCase().includes('missed') ? 'bg-rose-50 text-rose-700' : day.status?.toLowerCase().includes('off') ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>{day.status}</span></td>
                            <td className={`${tableCell} whitespace-nowrap font-medium`}>{formatDuration(day.workMinutes)}</td>
                            <td className={`${tableCell} whitespace-nowrap text-right font-bold`}>{formatCurrency(day.earnedSalary || 0)}</td>
                            <td className={`${tableCell} whitespace-nowrap text-right font-semibold text-rose-600`}>{day.deduction ? `-${formatCurrency(day.deduction)}` : '—'}</td>
                        </tr>)}</tbody>
                    </table></div></CardContent>
                </Card>

                <Card className="overflow-hidden rounded-2xl border-slate-200/80 shadow-sm">
                    <CardHeader className="border-b border-slate-100 bg-white px-5 py-5 md:px-6">
                        <CardTitle className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><Clock className="h-5 w-5 text-blue-600" /> Attendance logs</CardTitle>
                        <p className="text-sm text-slate-500">Clock-in, clock-out, and shift records for this payroll period.</p>
                    </CardHeader>
                    <CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left">
                        <thead className="bg-slate-50"><tr><th className={tableHead}>Date</th><th className={tableHead}>Status</th><th className={tableHead}>Check in</th><th className={tableHead}>Check out</th><th className={tableHead}>Total worked</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">{logs.length ? logs.map(log => <tr className="align-top transition-colors hover:bg-slate-50/80" key={`${log.date}-${log._id || ''}`}>
                            <td className={`${tableCell} whitespace-nowrap font-semibold`}>{log.date}</td><td className={tableCell}><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{log.status || '—'}</span></td>
                            <td className={`${tableCell} whitespace-nowrap`}>{formatTime(log.checkIn)}</td><td className={`${tableCell} whitespace-nowrap`}>{formatTime(log.checkOut)}</td><td className={`${tableCell} whitespace-nowrap font-semibold`}>{formatDuration(log.duration)}</td>
                        </tr>) : <tr><td colSpan="5" className="px-4 py-12 text-center"><div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Clock className="h-5 w-5" /></div><p className="font-semibold text-slate-700">No attendance logs found</p><p className="mt-1 text-sm text-slate-500">There are no saved attendance records for this payroll period.</p></td></tr>}</tbody>
                    </table></div></CardContent>
                </Card>
            </div>
        </div>;
    }

    return (
        <div className="p-4 md:p-8 space-y-8 bg-slate-50/30 min-h-screen">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6">
                <div className="space-y-1">
                    <h1 className="text-4xl font-black text-slate-900 tracking-tight">Payroll Management</h1>
                    <p className="text-slate-500 font-medium">Manage monthly salaries, attendance reconciliation, and automated deductions.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex bg-muted/50 p-1 rounded-xl border border-border/40 items-center">
                        <Input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="bg-transparent text-sm font-semibold px-3 py-1.5 focus:outline-none border-none h-auto w-auto cursor-pointer shadow-none focus-visible:ring-0"
                        />
                    </div>
                </div>
            </div>

            {/* ── Tab Bar ── */}
            <div className="flex gap-1 bg-slate-100 p-1 rounded-2xl w-fit border border-slate-200 shadow-sm">
                <button onClick={() => setActiveTab('payroll')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === 'payroll' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                    <DollarSign className="h-4 w-4" /> Payroll
                </button>
                <button onClick={() => setActiveTab('expenses')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === 'expenses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                    <Wallet className="h-4 w-4" /> Expense Management
                </button>
            </div>

            {/* ── Expense Management Tab ── */}
            {activeTab === 'expenses' && <ExpenseManagement employees={employees} />}

            {/* ── Payroll Tab ── */}
            {activeTab === 'payroll' && <>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 py-2">
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <Button
                            onClick={() => handleGeneratePayroll(15)}
                            disabled={generatingCycle !== null}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-11 px-6 rounded-xl rounded-r-none border-r border-emerald-500 whitespace-nowrap transition-all active:scale-95"
                        >
                            {generatingCycle === 15 ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DollarSign className="mr-2 h-4 w-4" />}
                            Calculate 1st-15th
                        </Button>
                        <Button
                            onClick={() => handleGeneratePayroll(31)}
                            disabled={generatingCycle !== null}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-11 px-6 rounded-xl rounded-l-none whitespace-nowrap transition-all active:scale-95"
                        >
                            {generatingCycle === 31 ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DollarSign className="mr-2 h-4 w-4" />}
                            Calculate 16th-End
                        </Button>
                    </div>

                    <Button
                        variant="outline"
                        onClick={() => setShowAdvanced(!showAdvanced)}
                        className={`h-11 px-6 rounded-2xl border-2 border-dashed transition-all whitespace-nowrap font-bold ${showAdvanced ? 'bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-200' : 'text-slate-500 hover:border-slate-400'}`}
                    >
                        <Settings2 className={`mr-2 h-4 w-4 ${showAdvanced ? 'animate-spin-slow' : ''}`} />
                        {showAdvanced ? 'Hide Advanced Tools' : 'Advanced Options'}
                        {showAdvanced ? <ChevronUp className="ml-2 h-4 w-4" /> : <ChevronDown className="ml-2 h-4 w-4" />}
                    </Button>
                </div>
            </div>



            {/* Advanced Tools Panel */}
            {showAdvanced && (
                <div className="mb-6 p-4 bg-white rounded-2xl border border-blue-100 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="bg-blue-100 p-2 rounded-lg">
                                <Calendar className="h-5 w-5 text-blue-600" />
                            </div>
                            <div>
                                <p className="text-xs font-bold text-blue-900 uppercase tracking-wider">Custom Range Calculation</p>
                                <p className="text-[10px] text-blue-500">Generate payroll for any specific window of dates</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 bg-blue-50/50 p-1.5 rounded-xl border border-blue-100/50">
                            <Input 
                                type="date" 
                                className="h-9 text-xs w-[140px] bg-white border-blue-100" 
                                value={customStart}
                                onChange={(e) => setCustomStart(e.target.value)}
                            />
                            <span className="text-blue-300 font-bold">TO</span>
                            <Input 
                                type="date" 
                                className="h-9 text-xs w-[140px] bg-white border-blue-100" 
                                value={customEnd}
                                onChange={(e) => setCustomEnd(e.target.value)}
                            />
                            <Button 
                                onClick={() => handleGeneratePayroll(null, true)}
                                disabled={generatingCycle !== null}
                                className="h-9 bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 rounded-lg"
                            >
                                {generatingCycle === 'custom' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Run Calculation'}
                            </Button>
                        </div>

                        {can('payroll', 'edit') && payrolls.length > 0 && (
                            <div className="pl-4 border-l border-muted/30">
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={handleDeleteAllPayrolls}
                                    className="bg-rose-50/50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-100 hover:border-rose-600 transition-all h-10 px-4 font-bold text-xs uppercase tracking-widest rounded-xl"
                                >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Clear History
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Filter Bar */}
            <Card className="border border-border/40 shadow-sm overflow-hidden mb-4">
                <div className="p-4">
                    <div className="flex flex-col md:flex-row items-center gap-4">
                        <div className="relative flex-1 w-full">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                            <Input
                                placeholder="Search by name or ID..."
                                className="pl-9 h-10 w-full shadow-sm"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="flex gap-2 w-full md:w-auto flex-wrap">
                            <select
                                className="h-10 w-full md:w-48 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:ring-1 focus:ring-primary"
                                value={selectedEmployeeId}
                                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                            >
                                <option value="All">All Employees</option>
                                {employees
                                    .filter(emp => selectedDepartment === 'All' || emp.department === selectedDepartment)
                                    .map(emp => (
                                    <option key={emp._id} value={emp._id}>{emp.name}{emp.employeeId ? ` (${emp.employeeId})` : ''}</option>
                                ))}
                            </select>
                            <select
                                className="h-10 w-full md:w-48 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:ring-1 focus:ring-primary"
                                value={selectedDepartment}
                                onChange={(e) => setSelectedDepartment(e.target.value)}
                            >
                                <option value="All">All Departments</option>
                                {departments.map(dept => (
                                    <option key={dept} value={dept}>{dept}</option>
                                ))}
                            </select>
                            <select
                                className="h-10 w-full md:w-52 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:ring-1 focus:ring-primary"
                                value={selectedGenerationDate}
                                onChange={(e) => setSelectedGenerationDate(e.target.value)}
                            >
                                <option value="All">All Generation Dates</option>
                                {generationDates.map(d => (
                                    <option key={d} value={d}>
                                        {d === generationDates[0] ? `📅 ${d} (Latest)` : `📅 ${d}`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
            </Card>

            <Card className="border-muted/40 shadow-sm">
                <CardHeader className="pb-3">
                    <CardTitle>Payroll Records for {selectedMonth}</CardTitle>
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : (
                        <div className="rounded-md border border-muted/40 overflow-x-auto">
                            <table className="w-full text-sm text-left whitespace-nowrap min-w-[1000px]">
                                <thead className="bg-muted/50 text-muted-foreground font-medium">
                                    <tr>
                                        <th className="h-10 px-4 py-3 align-middle">Employee</th>
                                        <th className="h-10 px-4 py-3 align-middle">Department</th>
                                        <th className="h-10 px-4 py-3 align-middle">Generated At</th>
                                        <th className="h-10 px-4 py-3 align-middle">Base Salary</th>
                                        <th className="h-10 px-4 py-3 align-middle text-center">Lates</th>
                                        <th className="h-10 px-4 py-3 align-middle text-center">Absents</th>
                                        <th className="h-10 px-4 py-3 align-middle text-center">Overtime</th>
                                        <th className="h-10 px-4 py-3 align-middle text-right">Deductions</th>
                                        <th className="h-10 px-4 py-3 align-middle text-right">Net Salary</th>

                                        <th className="h-10 px-4 py-3 align-middle text-center">Status</th>
                                        <th className="h-10 px-4 py-3 align-middle text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40 bg-card">
                                    {filteredPayrolls.length === 0 ? (
                                        <tr>
                                            <td colSpan="11" className="p-8 text-center text-muted-foreground">
                                                No payroll records found for this selection.
                                                <br />
                                                Click "Generate Payroll" to calculate.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredPayrolls.map((payroll) => (
                                            <React.Fragment key={payroll._id}>
                                                <tr 
                                                    className={`hover:bg-muted/30 transition-colors cursor-pointer ${payroll.userId?.status === 'Deleted' ? 'line-through opacity-50 bg-muted/20' : ''}`}
                                                    onClick={() => toggleExpand(payroll._id)}
                                                    title="Click to view calculation breakdown"
                                                >
                                                    <td className="p-4 align-middle font-medium">
                                                        {payroll.userId?.name || 'Unknown'} {payroll.userId?.status === 'Deleted' && <span className="text-rose-500 text-xs ml-1">(Deleted)</span>}
                                                        <div className="text-xs text-muted-foreground font-normal">{payroll.userId?.role}</div>
                                                    </td>
                                                    <td className="p-4 align-middle">
                                                        <Badge variant="secondary" className="font-normal">{payroll.userId?.department}</Badge>
                                                    </td>
                                                    <td className="p-4 align-middle text-xs text-muted-foreground whitespace-nowrap">
                                                        {new Date(payroll.createdAt || new Date()).toLocaleString('en-US', {
                                                            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                                                        })}
                                                    </td>
                                                    <td className="p-4 align-middle">
                                                        {formatCurrency(payroll.salary)}
                                                    </td>
                                                    <td className="p-4 align-middle text-center">
                                                        {payroll.totalLates}
                                                        {payroll.deductions?.lateDeduction > 0 &&
                                                            <span className="block text-xs text-rose-500">(-{formatCurrency(payroll.deductions.lateDeduction)})</span>
                                                        }
                                                    </td>
                                                    <td className="p-4 align-middle text-center">
                                                        {payroll.totalAbsents}
                                                        {payroll.deductions?.absentDeduction > 0 &&
                                                            <span className="block text-xs text-rose-500">(-{formatCurrency(payroll.deductions.absentDeduction)})</span>
                                                        }
                                                    </td>
                                                    <td className="p-4 align-middle text-center">
                                                        <div className="flex flex-col items-center">
                                                            <span className="font-medium text-blue-600">
                                                                {Math.floor((payroll.overtime?.minutes || 0) / 60)}h {(payroll.overtime?.minutes || 0) % 60}m
                                                            </span>
                                                            {payroll.overtime?.pay > 0 && (
                                                                <span className="text-xs text-emerald-600">+{formatCurrency(payroll.overtime.pay)}</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="p-4 align-middle text-right text-rose-600 font-medium">
                                                        {formatCurrency(payroll.deductions?.totalDeduction || 0)}
                                                    </td>

                                                    <td className="p-4 align-middle text-right font-bold text-emerald-600">
                                                        {formatCurrency(payroll.netSalary)}
                                                    </td>
                                                    <td className="p-4 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                                                        <div className="flex flex-col items-center gap-1">
                                                            <Badge variant={payroll.status === 'Paid' ? 'success' : 'outline'} className={payroll.status === 'Pending' ? 'text-amber-600 border-amber-200 bg-amber-50' : ''}>
                                                                {payroll.status}
                                                            </Badge>
                                                            {payroll.status === 'Paid' && payroll.paidAt && (
                                                                <span className="text-[10px] text-slate-400 font-medium">
                                                                    {new Date(payroll.paidAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="p-4 align-middle text-right flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs"
                                                            onClick={() => openPayrollSummary(payroll._id)}
                                                        >
                                                            <Eye className="mr-1.5 h-3.5 w-3.5" /> View Summary
                                                        </Button>
                                                        {payroll.status === 'Pending' && can('payroll', 'edit') && (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-8 text-xs hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200"
                                                                onClick={() => markAsPaid(payroll._id)}
                                                            >
                                                                Mark as Paid
                                                            </Button>
                                                        )}
                                                        {can('payroll', 'edit') && (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="h-8 w-8 p-0 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                                                                onClick={() => handleDeletePayroll(payroll._id)}
                                                                title="Delete Payroll"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        )}
                                                    </td>
                                                </tr>
                                                {expandedPayrollId === payroll._id && (
                                                    <tr className="bg-muted/10 border-b border-muted">
                                                        <td colSpan="11" className="p-6">
                                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                                                {/* Basis */}
                                                                <div className="space-y-3 bg-white p-4 rounded-md shadow-sm border border-border/50">
                                                                    <h4 className="font-semibold text-sm border-b pb-2 flex items-center gap-2">
                                                                        <Calendar className="h-4 w-4 text-blue-500" />
                                                                        Calculation Basis
                                                                    </h4>
                                                                    <div className="space-y-1">
                                                                        {payroll.calculationStartDate && payroll.calculationEndDate && (
                                                                            <div className="flex justify-between text-sm bg-blue-50/50 p-1.5 rounded-sm border border-blue-100 mb-2">
                                                                                <span className="text-blue-700 font-medium text-[13px]">Calculation Period:</span>
                                                                                <span className="font-bold text-blue-800 text-[13px]">
                                                                                    {new Date(payroll.calculationStartDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} 
                                                                                    {' - '} 
                                                                                    {new Date(payroll.calculationEndDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Total Days in Month:</span>
                                                                            <span className="font-medium">{payroll.daysInMonth || 30} Days</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Days Elapsed (Payable):</span>
                                                                            <span className="font-medium text-blue-600">{payroll.payableDays || payroll.totalDays} Days</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Off Days Passed (Paid):</span>
                                                                            <span className="font-medium">{payroll.offDays || 0} Days</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm font-medium border-t pt-2 mt-2">
                                                                            <span>Pro-Rated Base Salary:</span>
                                                                            <span>{formatCurrency((payroll.salary / (payroll.daysInMonth || 30)) * (payroll.payableDays || payroll.totalDays))}</span>
                                                                        </div>
                                                                        <p className="text-[10px] text-muted-foreground mt-1">
                                                                            *Salary is calculated up to the date generated, dividing monthly fixed salary by exact calendar days.
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                {/* Summary */}
                                                                <div className="space-y-3 bg-white p-4 rounded-md shadow-sm border border-border/50 overflow-hidden flex flex-col">
                                                                    <h4 className="font-semibold text-sm border-b pb-2">Working Summary</h4>
                                                                    <div className="space-y-1">
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Days Present:</span>
                                                                            <span className="font-medium">{payroll.presentDays} Days</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Days Absent:</span>
                                                                            <span className="font-medium text-rose-500">{payroll.totalAbsents} Days</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Short Hours:</span>
                                                                            <span className="font-medium text-rose-500">
                                                                                {Math.floor((payroll.shortHours?.minutes || 0) / 60)}h {(payroll.shortHours?.minutes || 0) % 60}m
                                                                            </span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm">
                                                                            <span className="text-muted-foreground">Overtime:</span>
                                                                            <span className="font-medium text-emerald-500">
                                                                                {Math.floor((payroll.overtime?.minutes || 0) / 60)}h {(payroll.overtime?.minutes || 0) % 60}m
                                                                            </span>
                                                                        </div>
                                                                    </div>

                                                                    {payroll.dailyBreakdown && payroll.dailyBreakdown.length > 0 && (
                                                                        <div className="mt-4 pt-4 border-t border-slate-100 flex-1">
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() => openPayrollSummary(payroll._id)}
                                                                                className="w-full text-[10px] font-black text-blue-600 hover:text-blue-700 hover:bg-blue-50 uppercase tracking-widest h-8 mb-2 border border-blue-100/50"
                                                                            >
                                                                                View Detailed Breakdown
                                                                                <Eye className="ml-2 h-3 w-3" />
                                                                            </Button>
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* Financials */}
                                                                <div className="space-y-3 bg-white p-4 rounded-md shadow-sm border border-border/50">
                                                                    <h4 className="font-semibold text-sm border-b pb-2 flex items-center gap-2">
                                                                        <DollarSign className="h-4 w-4 text-emerald-500" />
                                                                        Financial Breakdown
                                                                    </h4>
                                                                    <div className="space-y-1">
                                                                        <div className="flex justify-between text-sm text-emerald-600">
                                                                            <span>Overtime Earned:</span>
                                                                            <span>+{formatCurrency(payroll.overtime?.pay || 0)}</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm text-rose-500">
                                                                            <span>Absent Penalty:</span>
                                                                            <span>-{formatCurrency(payroll.deductions?.absentDeduction || 0)}</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm text-rose-500">
                                                                            <span>Late Penalty:</span>
                                                                            <span>-{formatCurrency(payroll.deductions?.lateDeduction || 0)}</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm text-rose-500">
                                                                            <span>Short Hours Penalty:</span>
                                                                            <span>-{formatCurrency(payroll.shortHours?.pay || 0)}</span>
                                                                        </div>
                                                                        <div className="flex justify-between text-sm font-bold border-t pt-2 mt-2">
                                                                            <span>Final Net Salary:</span>
                                                                            <span className="text-emerald-600">{formatCurrency(payroll.netSalary)}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
            </>}
        </div>
    );
};

export default PayrollManagement;

