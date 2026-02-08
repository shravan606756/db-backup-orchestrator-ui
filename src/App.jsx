import { useState, useEffect } from 'react';
import axios from 'axios';
import {
    Activity,
    Database,
    Download,
    HardDrive,
    Plus,
    Server,
    Clock,
    CheckCircle,
    AlertCircle,
    Loader2,
    XCircle,
    RefreshCw,
    Box,
    FileText,
    Calendar,
    Terminal,
    Cpu,
    Shield,
    Zap
} from 'lucide-react';
// Configure Axios base URL
const api = axios.create({
    baseURL: 'http://localhost:8080/api',
});
// --- HELPER FUNCTIONS ---
const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    if (!bytes) return '--';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};
const formatDuration = (startedAt, completedAt, status) => {
    if (status === 'IN_PROGRESS') return <span className="text-blue-400 animate-pulse">Running...</span>;
    if (status === 'PENDING') return <span className="text-yellow-500/70">Pending...</span>;
    if (!startedAt || !completedAt) return '--';
    const start = new Date(startedAt);
    const end = new Date(completedAt);
    const diffInSeconds = (end - start) / 1000;
    if (diffInSeconds < 1) return '< 1s';
    if (diffInSeconds < 60) return `${diffInSeconds.toFixed(1)}s`;
    const minutes = Math.floor(diffInSeconds / 60);
    const seconds = (diffInSeconds % 60).toFixed(0);
    return `${minutes}m ${seconds}s`;
};
const formatRelativeTime = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString();
};
// Database specific colors/icons
const getDbConfig = (type) => {
    const configs = {
        POSTGRESQL: { color: 'text-blue-400', bg: 'bg-blue-900/20', border: 'border-blue-500/30', label: 'PostgreSQL' },
        MYSQL: { color: 'text-orange-400', bg: 'bg-orange-900/20', border: 'border-orange-500/30', label: 'MySQL' },
        MONGODB: { color: 'text-emerald-400', bg: 'bg-emerald-900/20', border: 'border-emerald-500/30', label: 'MongoDB' },
        ORACLE: { color: 'text-red-400', bg: 'bg-red-900/20', border: 'border-red-500/30', label: 'Oracle' },
        OTHERS: { color: 'text-purple-400', bg: 'bg-purple-900/20', border: 'border-purple-500/30', label: 'Others' },
    };
    return configs[type] || { color: 'text-slate-400', bg: 'bg-slate-800', border: 'border-slate-700', label: type };
};
// Status specific colors/icons
const getStatusConfig = (status) => {
    const configs = {
        PENDING: {
            styles: 'bg-yellow-900/20 text-yellow-400 border-yellow-500/30 animate-pulse',
            icon: Clock,
            label: 'PENDING'
        },
        IN_PROGRESS: {
            styles: 'bg-blue-900/20 text-blue-400 border-blue-500/30',
            icon: Loader2,
            animateIcon: true,
            label: 'RUNNING'
        },
        COMPLETED: {
            styles: 'bg-green-900/20 text-green-400 border-green-500/30',
            icon: CheckCircle,
            label: 'SUCCESS'
        },
        FAILED: {
            styles: 'bg-red-900/20 text-red-500 border-red-500/30',
            icon: XCircle,
            label: 'FAILED'
        },
    };
    return configs[status] || configs.PENDING;
};
function App() {
    const [backups, setBackups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    // Form State
    const [jobName, setJobName] = useState('');
    const [databaseType, setDatabaseType] = useState('POSTGRESQL');
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [uploadSuccess, setUploadSuccess] = useState(false);
    // Statistics
    const totalBackups = backups.length;
    const completedBackups = backups.filter(b => b.status === 'COMPLETED').length;
    const successRate = totalBackups > 0 ? ((completedBackups / totalBackups) * 100).toFixed(1) : '0.0';
    const totalStorageBytes = backups.reduce((acc, curr) => acc + (Number(curr.sizeBytes) || 0), 0);
    const totalStorageMB = (totalStorageBytes / (1024 * 1024)).toFixed(2);
    // Fetch Backups
    const fetchBackups = async (isBackground = false) => {
        try {
            if (!isBackground) setLoading(true);
            const response = await api.get('/backups');
            // Sort by id descending (newest first)
            const sortedData = response.data.sort((a, b) => b.id - a.id);
            setBackups(sortedData);
            setError(null);
        } catch (err) {
            console.error('Error fetching backups:', err);
            // Only set error if we don't have data already (to avoid flashing error on background poll failure)
            if (backups.length === 0) setError('Unable to fetch backup jobs. Is the backend running?');
        } finally {
            setLoading(false);
        }
    };
    // Poll every 2 seconds
    useEffect(() => {
        fetchBackups();
        const interval = setInterval(() => fetchBackups(true), 2000);
        return () => clearInterval(interval);
    }, []);
    // Handle Upload
    const handleUpload = async (e) => {
        e.preventDefault();
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);
        formData.append('jobName', jobName);
        formData.append('databaseType', databaseType);
        setUploading(true);
        setUploadSuccess(false);
        try {
            await api.post('/backups/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setUploadSuccess(true);
            await fetchBackups();
            // Auto close after success
            setTimeout(() => {
                setIsModalOpen(false);
                setJobName('');
                setFile(null);
                setUploadSuccess(false);
            }, 1500);
        } catch (err) {
            console.error('Upload failed:', err);
            alert('Upload failed. Please try again.');
        } finally {
            setUploading(false);
        }
    };
    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 font-sans selection:bg-indigo-500/30">
            {/* TOP BAR / TERMINAL HEADER */}
            <div className="border-b border-slate-800 mb-8 pb-4 flex justify-between items-center bg-slate-950/50 backdrop-blur-sm sticky top-0 z-40">
                <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
                    <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
                    <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
                    <div className="h-6 w-px bg-slate-800 mx-1"></div>
                    <span className="font-mono text-sm text-slate-500">root@resilient-engine:~# ./dashboard</span>
                </div>
                <div className="flex items-center gap-2">
                    <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    <span className="font-mono text-xs text-green-500">SYSTEM_ONLINE</span>
                </div>
            </div>
            {/* HEADER */}
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
                        <Terminal className="w-8 h-8 text-indigo-500" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-tight">
                            RESILIENT_DB <span className="text-indigo-500">ENGINE</span>
                        </h1>
                        <p className="text-slate-500 text-xs font-mono uppercase tracking-widest mt-1">Backup Orchestration & Recovery</p>
                    </div>
                </div>
            </header>
            {/* ERROR BANNER */}
            {error && (
                <div className="mb-8 p-4 bg-red-900/10 border border-red-500/20 rounded-lg flex items-center justify-between text-red-400 animate-in fade-in slide-in-from-top-2 font-mono text-sm">
                    <div className="flex items-center gap-3">
                        <AlertCircle className="w-5 h-5" />
                        <span>[ERROR] {error}</span>
                    </div>
                    <button
                        onClick={() => fetchBackups()}
                        className="px-3 py-1 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded transition-colors flex items-center gap-2 text-xs uppercase"
                    >
                        <RefreshCw className="w-3 h-3" /> Retry Connection
                    </button>
                </div>
            )}
            {/* STATS CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <StatsCard
                    icon={<Database className="w-5 h-5 text-indigo-400" />}
                    label="TOTAL_JOBS"
                    value={totalBackups.toString().padStart(3, '0')}
                    color="indigo"
                />
                <StatsCard
                    icon={<Shield className="w-5 h-5 text-emerald-400" />}
                    label="SUCCESS_RATE"
                    value={`${successRate}%`}
                    color="green"
                />
                <StatsCard
                    icon={<HardDrive className="w-5 h-5 text-sky-400" />}
                    label="STORAGE_USED"
                    value={totalStorageMB}
                    unit="MB"
                    color="blue"
                />
            </div>
            {/* MAIN ACTION AREA */}
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-sm font-mono text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Activity className="w-4 h-4" />
                    Live Data Stream
                </h2>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="group flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded font-medium text-sm transition-all shadow-lg shadow-indigo-600/10 active:scale-95 border border-indigo-500/50"
                >
                    <Plus className="w-4 h-4" />
                    NEW_BACKUP_JOB
                </button>
            </div>
            {/* TABLE */}
            <div className="bg-slate-900 rounded-lg border border-slate-800 shadow-2xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-950 text-slate-500 text-xs font-mono uppercase border-b border-slate-800">
                                <th className="p-4 w-20 border-r border-slate-800">ID</th>
                                <th className="p-4 border-r border-slate-800">Job Name</th>
                                <th className="p-4 border-r border-slate-800">Type</th>
                                <th className="p-4 border-r border-slate-800">Timestamp</th>
                                <th className="p-4 border-r border-slate-800">Duration</th>
                                <th className="p-4 border-r border-slate-800">Status</th>
                                <th className="p-4 border-r border-slate-800">Size</th>
                                <th className="p-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 font-mono text-sm">
                            {loading && backups.length === 0 ? (
                                // Skeleton Loading State
                                [...Array(3)].map((_, i) => (
                                    <tr key={i} className="animate-pulse bg-slate-900/50">
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-8"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-32"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-20"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-24"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-16"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-20"></div></td>
                                        <td className="p-4 border-r border-slate-800"><div className="h-4 bg-slate-800 rounded w-16"></div></td>
                                        <td className="p-4"></td>
                                    </tr>
                                ))
                            ) : backups.length === 0 ? (
                                // Empty State
                                <tr>
                                    <td colSpan="8" className="p-12 text-center">
                                        <div className="flex flex-col items-center justify-center text-slate-600">
                                            <Box className="w-10 h-10 mb-3 opacity-50" />
                                            <h3 className="text-sm font-mono uppercase mb-1">No_Data_Found</h3>
                                            <p className="text-xs mb-4">Initialize first backup sequence.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                backups.map((job) => {
                                    const dbConfig = getDbConfig(job.databaseType);
                                    const statusConfig = getStatusConfig(job.status);
                                    const StatusIcon = statusConfig.icon;
                                    return (
                                        <tr key={job.id} className="group hover:bg-slate-800/50 transition-colors">
                                            <td className="p-4 text-slate-500 border-r border-slate-800">
                                                <span className="opacity-50">#</span>{job.id}
                                            </td>
                                            <td className="p-4 font-sans border-r border-slate-800">
                                                <div className="font-medium text-slate-300 group-hover:text-white transition-colors flex items-center gap-2">
                                                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                                                    {job.jobName}
                                                </div>
                                            </td>
                                            <td className="p-4 border-r border-slate-800">
                                                <span className={`text-xs px-2 py-0.5 rounded border ${dbConfig.bg} ${dbConfig.color} ${dbConfig.border} uppercase font-bold tracking-wider`}>
                                                    {dbConfig.label}
                                                </span>
                                            </td>
                                            <td className="p-4 text-slate-400 text-xs border-r border-slate-800">
                                                {formatRelativeTime(job.createdAt)}
                                            </td>
                                            <td className="p-4 text-slate-400 text-xs border-r border-slate-800">
                                                {formatDuration(job.startedAt, job.completedAt, job.status)}
                                            </td>
                                            <td className="p-4 border-r border-slate-800">
                                                <div className={`inline-flex items-center gap-2 ${statusConfig.color}`}>
                                                    <div className={`w-1.5 h-1.5 rounded-full ${statusConfig.styles.split(' ')[1].replace('text-', 'bg-')}`}></div>
                                                    <span className={`text-xs font-bold ${statusConfig.styles.split(' ')[1]}`}>
                                                        {statusConfig.label}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="p-4 text-slate-400 text-xs border-r border-slate-800">
                                                {formatBytes(Number(job.sizeBytes))}
                                            </td>
                                            <td className="p-4 text-right">
                                                {job.status === 'COMPLETED' ? (
                                                    <a
                                                        href={`http://localhost:8080/api/backups/download/${job.id}`}
                                                        className="text-indigo-400 hover:text-indigo-300 text-xs uppercase font-bold tracking-wide hover:underline cursor-pointer"
                                                    >
                                                        [ DOWNLOAD ]
                                                    </a>
                                                ) : (
                                                    <span className="text-slate-700 text-xs uppercase cursor-not-allowed">
                                                        [ ------ ]
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            {/* FOOTER */}
            <div className="mt-8 border-t border-slate-800 pt-4 flex justify-between items-center text-xs font-mono text-slate-600">
                <span>RESILIENT_DB_ENGINE v1.0.0</span>
                <span>STATUS: ACTIVE | PORT: 8080</span>
            </div>
            {/* MODAL */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 font-sans">
                    <div className="bg-slate-900 rounded-lg border border-slate-700 w-full max-w-md shadow-2xl p-0 relative overflow-hidden">
                        {/* Modal Header */}
                        <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center">
                            <h3 className="tex-sm font-bold flex items-center gap-2 text-white font-mono uppercase">
                                <Plus className="w-4 h-4 text-indigo-500" />
                                Initialize_Backup_Job
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-white transition-colors">
                                <XCircle className="w-5 h-5" />
                            </button>
                        </div>
                        {uploadSuccess && (
                            <div className="absolute inset-0 bg-slate-900 z-10 flex flex-col items-center justify-center animate-in fade-in zoom-in duration-300">
                                <div className="bg-green-500/10 p-4 rounded-full mb-4 border border-green-500/20">
                                    <CheckCircle className="w-12 h-12 text-green-500" />
                                </div>
                                <h3 className="text-lg font-bold text-white mb-1 font-mono">UPLOAD_COMPLETE</h3>
                                <p className="text-slate-500 text-sm">Sequence initialized successfully.</p>
                            </div>
                        )}
                        <form onSubmit={handleUpload} className="p-6 space-y-5">
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider">Job Identifier</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full bg-slate-950 border border-slate-700 rounded-md px-3 py-2.5 text-white placeholder-slate-700 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-mono text-sm"
                                    placeholder="prod-backup-001"
                                    value={jobName}
                                    onChange={e => setJobName(e.target.value)}
                                    disabled={uploading}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider">Database Engine</label>
                                <div className="relative">
                                    <select
                                        className="w-full bg-slate-950 border border-slate-700 rounded-md px-3 py-2.5 text-white focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none appearance-none cursor-pointer font-mono text-sm"
                                        value={databaseType}
                                        onChange={e => setDatabaseType(e.target.value)}
                                        disabled={uploading}
                                    >
                                        <option value="POSTGRESQL">PostgreSQL</option>
                                        <option value="MYSQL">MySQL</option>
                                        <option value="MONGODB">MongoDB</option>
                                        <option value="ORACLE">Oracle</option>
                                        {/* NEW OPTION ADDED HERE */}
                                        <option value="OTHERS">Others (Generic)</option>
                                    </select>
                                    <Database className="absolute right-3 top-3 w-4 h-4 text-slate-600 pointer-events-none" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider">Source File</label>
                                <div className={`bg-slate-950 border border-dashed border-slate-700 rounded-md p-6 text-center transition-all relative group ${file ? 'border-green-500/50 bg-green-900/10' : 'hover:border-indigo-500/50 hover:bg-slate-900/50'}`}>
                                    <input
                                        type="file"
                                        required
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                                        onChange={e => setFile(e.target.files[0])}
                                        disabled={uploading}
                                    />
                                    {file ? (
                                        <div className="flex flex-col items-center justify-center gap-2 text-green-400">
                                            <FileText className="w-8 h-8 opacity-80" />
                                            <span className="font-mono text-sm truncate max-w-[200px]">{file.name}</span>
                                            <span className="text-[10px] uppercase tracking-widest text-green-500/60 bg-green-500/10 px-2 py-0.5 rounded">Ready</span>
                                        </div>
                                    ) : (
                                        <div className="text-slate-500 flex flex-col items-center gap-2">
                                            <UploadIcon className="w-8 h-8 text-slate-700 group-hover:text-indigo-500 transition-colors" />
                                            <p className="text-xs font-mono text-slate-400">DRAG_DROP_OR_CLICK</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded border border-slate-700 font-mono text-sm uppercase transition-colors"
                                    disabled={uploading}
                                >
                                    Terminate
                                </button>
                                <button
                                    type="submit"
                                    disabled={uploading}
                                    className="flex-[2] bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2 rounded border border-indigo-400/20 font-mono text-sm uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                                >
                                    {uploading ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            UPLOADING...
                                        </>
                                    ) : (
                                        <>
                                            <Zap className="w-4 h-4" />
                                            EXECUTE
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
// Sub-component for Stats Cards
const StatsCard = ({ icon, label, value, unit, color }) => (
    <div className="bg-slate-900 p-5 rounded-lg border border-slate-800 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors">
        <div className="flex justify-between items-start mb-2">
            <p className="text-slate-500 text-xs font-mono font-bold uppercase tracking-wider">{label}</p>
            {icon}
        </div>
        <h3 className="text-2xl font-mono font-bold text-white tracking-tight">
            {value}
            {unit && <span className="text-sm text-slate-600 ml-1 font-normal">{unit}</span>}
        </h3>
        <div className={`absolute bottom-0 left-0 h-0.5 w-full bg-${color}-500/20`}>
            <div className={`h-full bg-${color}-500/50 w-2/3`}></div>
        </div>
    </div>
);
const UploadIcon = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" /><path d="M12 12v9" /><path d="m16 16-4-4-4 4" /></svg>
);
export default App;