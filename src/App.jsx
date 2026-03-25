import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, onAuthStateChanged, signOut } from 'firebase/auth';
import { db, auth } from './firebase';
import { format } from 'date-fns';
import { LayoutDashboard, ReceiptText, Users, Settings, Search, CheckCircle2, LogOut } from 'lucide-react';
import clsx from 'clsx';

function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const [currentView, setCurrentView] = useState('dashboard');
  const [transactions, setTransactions] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Authentication Effect
  useEffect(() => {
    // Check if handling an inbound magic link
    if (isSignInWithEmailLink(auth, window.location.href)) {
      setAuthLoading(true);
      let emailForSignIn = window.localStorage.getItem('emailForSignIn');
      if (!emailForSignIn) {
        emailForSignIn = window.prompt('Please provide your admin email for confirmation');
      }
      
      if (emailForSignIn) {
        signInWithEmailLink(auth, emailForSignIn, window.location.href)
          .then((result) => {
            window.localStorage.removeItem('emailForSignIn');
            setUser(result.user);
            window.history.replaceState(null, '', window.location.pathname);
          })
          .catch((err) => {
            console.error(err);
            alert("Error signing in with magic link. The link may be expired.");
          })
          .finally(() => setAuthLoading(false));
      } else {
        setAuthLoading(false);
      }
    }

    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!isSignInWithEmailLink(auth, window.location.href)) {
         setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const sendMagicLink = async (e) => {
    e.preventDefault();
    setIsProcessing(true);
    const actionCodeSettings = {
      url: window.location.origin, 
      handleCodeInApp: true,
    };
    try {
      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      window.localStorage.setItem('emailForSignIn', email);
      setEmailSent(true);
    } catch (err) {
      console.error(err);
      alert("Failed to send magic link. Make sure 'Email Link (passwordless log in)' is enabled in Firebase Console.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Data Fetching Effect (Requires Auth)
  useEffect(() => {
    if (!user) return; // Only fetch if logged in
    const q = query(collection(db, 'transactions'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a, b) => (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0));
      setTransactions(data);
    });
    return () => unsubscribe();
  }, [user]);

  const handleMarkAsPaid = async (id) => {
    try {
      const docRef = doc(db, 'transactions', id);
      await updateDoc(docRef, { status: 'Paid', paidAt: serverTimestamp() });
    } catch (e) {
      alert("Failed to mark as paid.");
    }
  };

  // Filtered transactions
  const filteredTransactions = transactions.filter(t => {
    const matchesSearch = t.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) || t.mobileNumber?.includes(searchQuery);
    let matchesDate = true;
    if (dateFilter && t.timestamp) {
      matchesDate = format(t.timestamp.toDate(), 'yyyy-MM-dd') === dateFilter;
    }
    return matchesSearch && matchesDate;
  });

  const pendingTransactions = filteredTransactions.filter(t => t.status !== 'Paid');
  const paidTransactions = filteredTransactions.filter(t => t.status === 'Paid');

  // Calculate Analytics
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const totalPendingAmount = pendingTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0);
  const todaysRevenue = transactions.filter(t => t.status === 'Paid' && t.paidAt && format(t.paidAt.toDate(), 'yyyy-MM-dd') === todayStr).reduce((sum, t) => sum + (t.totalAmount || 0), 0);
  const totalSacksSoldToday = transactions.filter(t => t.timestamp && format(t.timestamp.toDate(), 'yyyy-MM-dd') === todayStr).reduce((total, t) => total + (t.items || []).reduce((s, i) => s + (i.quantity || 0), 0), 0);

  const generateCustomerList = () => {
    const customerMap = {};
    transactions.forEach(t => {
      if (!t.customerName) return;
      const key = t.mobileNumber || t.customerName;
      if (!customerMap[key]) {
        customerMap[key] = { name: t.customerName, mobile: t.mobileNumber, totalSpent: 0, pendingAmount: 0, ordersCount: 0, lastOrder: t.timestamp ? format(t.timestamp.toDate(), 'dd MMM yyyy') : 'N/A' };
      }
      customerMap[key].ordersCount += 1;
      if (t.status === 'Paid') customerMap[key].totalSpent += (t.totalAmount || 0);
      else customerMap[key].pendingAmount += (t.totalAmount || 0);
    });
    return Object.values(customerMap);
  };
  const customersList = generateCustomerList();

  // Authentication UI
  if (authLoading && !user) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50">Loading Dashboard...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-md p-8 border border-gray-200">
          <div className="flex justify-center mb-6">
            <LayoutDashboard className="h-12 w-12 text-primary" />
          </div>
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-6">Admin Dashboard Login</h2>
          
          {!emailSent ? (
            <form onSubmit={sendMagicLink} className="space-y-4">
              <p className="text-sm text-gray-600 mb-4 text-center">Enter your admin email to receive a passwordless login link.</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input 
                  type="email" 
                  required
                  placeholder="admin@example.com"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-primary outline-none"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <button disabled={isProcessing} type="submit" className="w-full bg-primary text-white p-3 rounded-lg font-bold">
                {isProcessing ? 'Sending Link...' : 'Send Magic Link'}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-4 py-4">
              <div className="bg-green-50 text-green-800 p-4 rounded-lg text-sm font-medium border border-green-200">
                Magic link sent! Please check your email inbox and click the link to securely log in.
              </div>
              <button onClick={() => setEmailSent(false)} className="text-primary text-sm font-semibold hover:underline mt-4">
                Use a different email
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden font-sans text-gray-900">
      
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col hidden lg:flex">
        <div className="h-16 flex items-center px-6 border-b border-gray-200">
          <ReceiptText className="h-6 w-6 text-primary mr-2" />
          <h1 className="text-xl font-bold text-gray-800 tracking-tight">Coconut Admin</h1>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button onClick={() => setCurrentView('dashboard')} className={clsx("w-full flex items-center px-4 py-3 font-medium rounded-lg transition-colors", currentView === 'dashboard' ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-50')}>
            <LayoutDashboard className="h-5 w-5 mr-3" /> Dashboard
          </button>
          <button onClick={() => setCurrentView('customers')} className={clsx("w-full flex items-center px-4 py-3 font-medium rounded-lg transition-colors", currentView === 'customers' ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-50')}>
            <Users className="h-5 w-5 mr-3" /> Customers
          </button>
          <button onClick={() => setCurrentView('settings')} className={clsx("w-full flex items-center px-4 py-3 font-medium rounded-lg transition-colors", currentView === 'settings' ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-50')}>
            <Settings className="h-5 w-5 mr-3" /> Settings
          </button>
        </nav>
        <div className="p-4 border-t border-gray-200 flex justify-between items-center">
          <div className="flex items-center">
             <div className="h-8 w-8 rounded-full bg-primary text-white flex items-center justify-center font-bold">A</div>
             <div className="ml-3"><p className="text-sm font-medium">Logged In</p></div>
          </div>
          <button onClick={() => signOut(auth)} className="text-gray-400 hover:text-red-500">
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 sticky top-0 z-10">
          <h2 className="text-xl font-semibold text-gray-800 capitalize">{currentView}</h2>
          
          <div className="flex space-x-3">
            {currentView === 'dashboard' && (
              <>
                <div className="relative hidden md:block">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input type="text" placeholder="Search name/phone..." className="pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-primary w-64" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
                <div className="relative hidden md:block">
                  <input type="date" className="px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-primary" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
                </div>
              </>
            )}
          </div>
        </header>

        <div className="p-6 space-y-6 flex-1">
          {currentView === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 pl-6 border-l-4 border-l-red-500">
                  <p className="text-sm font-medium text-gray-500 mb-1">Total Pending Amount</p>
                  <p className="text-3xl font-bold text-gray-900">₹{totalPendingAmount.toLocaleString()}</p>
                </div>
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 pl-6 border-l-4 border-l-green-500">
                  <p className="text-sm font-medium text-gray-500 mb-1">Today's Revenue</p>
                  <p className="text-3xl font-bold text-gray-900">₹{todaysRevenue.toLocaleString()}</p>
                </div>
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 pl-6 border-l-4 border-l-blue-500">
                  <p className="text-sm font-medium text-gray-500 mb-1">Total Sacks Sold Today</p>
                  <p className="text-3xl font-bold text-gray-900">{totalSacksSoldToday}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 h-[calc(100vh-280px)] min-h-[500px]">
                <div className="flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-gray-200 bg-red-50/50 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-red-800 flex items-center">Pending Udhaari <span className="ml-2 bg-red-100 text-red-700 py-0.5 px-2.5 rounded-full text-xs font-medium">{pendingTransactions.length}</span></h3>
                  </div>
                  <div className="overflow-auto flex-1">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-gray-50 text-gray-600 sticky top-0 shadow-sm">
                        <tr><th className="px-5 py-3 font-medium">Date & Time</th><th className="px-5 py-3 font-medium">Customer</th><th className="px-5 py-3 font-medium text-right">Amount</th><th className="px-5 py-3 font-medium text-center">Action</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pendingTransactions.map((t, idx) => (
                          <tr key={t.id} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/30"}>
                            <td className="px-5 py-3 text-gray-500">{t.timestamp ? format(t.timestamp.toDate(), 'dd MMM yy, hh:mm a') : 'N/A'}</td>
                            <td className="px-5 py-3"><div className="font-medium text-gray-900">{t.customerName}</div><div className="text-xs text-gray-500">{t.mobileNumber}</div></td>
                            <td className="px-5 py-3 text-right"><span className="font-semibold text-red-600">₹{t.totalAmount?.toLocaleString()}</span></td>
                            <td className="px-5 py-3 text-center"><button onClick={() => handleMarkAsPaid(t.id)} className="inline-flex items-center px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium"><CheckCircle2 className="h-4 w-4 mr-1.5" /> Receive</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-gray-200 bg-green-50/50 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-green-800 flex items-center">Received Payments <span className="ml-2 bg-green-100 text-green-700 py-0.5 px-2.5 rounded-full text-xs font-medium">{paidTransactions.length}</span></h3>
                  </div>
                  <div className="overflow-auto flex-1">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-gray-50 text-gray-600 sticky top-0 shadow-sm">
                        <tr><th className="px-5 py-3 font-medium">Date & Time</th><th className="px-5 py-3 font-medium">Customer</th><th className="px-5 py-3 font-medium text-right">Amount</th><th className="px-5 py-3 font-medium text-center">Status</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {paidTransactions.map((t, idx) => (
                          <tr key={t.id} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/30"}>
                            <td className="px-5 py-3 text-gray-500"><div>{t.timestamp ? format(t.timestamp.toDate(), 'dd MMM yy') : 'N/A'}</div><div className="text-xs text-green-600">Paid: {t.paidAt ? format(t.paidAt.toDate(), 'hh:mm a') : 'N/A'}</div></td>
                            <td className="px-5 py-3"><div className="font-medium text-gray-900">{t.customerName}</div><div className="text-xs text-gray-500">{t.mobileNumber}</div></td>
                            <td className="px-5 py-3 text-right"><span className="font-semibold text-green-600">₹{t.totalAmount?.toLocaleString()}</span></td>
                            <td className="px-5 py-3 text-center"><span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">Paid</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {currentView === 'customers' && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col h-[calc(100vh-140px)]">
              <div className="px-5 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                <h3 className="text-lg font-semibold text-gray-800 flex items-center"><Users className="h-5 w-5 mr-2 text-primary" /> Customer Directory</h3>
              </div>
              <div className="overflow-auto flex-1 p-0">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-gray-50 text-gray-600 sticky top-0 shadow-sm">
                    <tr><th className="px-5 py-3">Customer Name</th><th className="px-5 py-3">Mobile Number</th><th className="px-5 py-3 text-right">Total Spent</th><th className="px-5 py-3 text-right">Pending Amount</th><th className="px-5 py-3 text-center">Orders</th><th className="px-5 py-3 text-right">Last Order</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {customersList.map((c, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/30"}>
                        <td className="px-5 py-4 font-medium text-gray-900">{c.name}</td><td className="px-5 py-4 text-gray-600">{c.mobile || 'N/A'}</td><td className="px-5 py-4 text-right font-semibold text-green-600">₹{c.totalSpent.toLocaleString()}</td><td className="px-5 py-4 text-right font-semibold text-red-600">{c.pendingAmount > 0 ? `₹${c.pendingAmount.toLocaleString()}` : <span className="text-gray-400">Nil</span>}</td><td className="px-5 py-4 text-center">{c.ordersCount}</td><td className="px-5 py-4 text-right text-gray-500">{c.lastOrder}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {currentView === 'settings' && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-w-2xl">
               <h4 className="text-sm font-semibold text-gray-900 mb-2">Account ID</h4>
               <p className="text-sm text-gray-500 mb-4">{user.uid}</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
