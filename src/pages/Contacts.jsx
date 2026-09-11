import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { usePresence, isContactOnline } from '../hooks/usePresence';
import ContactListItem from '../components/ContactListItem';
import AddContactModal from '../components/AddContactModal';
import NotificationBanner from '../components/NotificationBanner';
import RingtoneSettingsModal from '../components/RingtoneSettingsModal';
import {
  Video,
  UserPlus,
  LogOut,
  Search,
  Users,
  Wifi,
  WifiOff,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  Trash2,
  Music,
} from 'lucide-react';
import { getCallHistory, clearCallHistory } from '../lib/callHistory';

export default function Contacts({ onCallInitiated }) {
  const { currentUser, userProfile, logout } = useAuth();

  const [activeTab, setActiveTab] = useState('contacts'); // 'contacts' | 'history'
  const [contacts, setContacts] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [callHistory, setCallHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterQuery, setFilterQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRingtoneModalOpen, setIsRingtoneModalOpen] = useState(false);

  // Load call history on mount and when tab changes
  useEffect(() => {
    if (currentUser?.uid) {
      setCallHistory(getCallHistory(currentUser.uid));
    }
  }, [currentUser?.uid, activeTab]);

  // 1. Listen for user's added contacts in real time
  useEffect(() => {
    if (!currentUser?.uid) return;

    const contactsQuery = query(
      collection(db, 'contacts'),
      where('ownerId', '==', currentUser.uid)
    );

    const unsubscribeContacts = onSnapshot(
      contactsQuery,
      (snapshot) => {
        const contactList = [];
        snapshot.forEach((d) => {
          contactList.push({ id: d.id, ...d.data() });
        });
        setContacts(contactList);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching contacts:', error);
        setLoading(false);
      }
    );

    return () => unsubscribeContacts();
  }, [currentUser?.uid]);

  // 2. Real-time subscription to each contact's user profile document to mirror presence
  useEffect(() => {
    if (contacts.length === 0) {
      setProfiles({});
      return;
    }

    const unsubscribers = contacts.map((c) => {
      const userDocRef = doc(db, 'users', c.contactUid);
      return onSnapshot(userDocRef, (snap) => {
        if (snap.exists()) {
          setProfiles((prev) => ({
            ...prev,
            [c.contactUid]: snap.data(),
          }));
        }
      });
    });

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [contacts]);

  // Handle contact deletion
  const handleDeleteContact = async (contactId) => {
    try {
      await deleteDoc(doc(db, 'contacts', contactId));
    } catch (err) {
      console.error('Failed to delete contact:', err);
    }
  };

  const navigate = useNavigate();

  // Handle initiating a call
  const handleStartCall = (contact) => {
    navigate('/call', {
      state: {
        isCaller: true,
        calleeUid: contact.contactUid,
        calleeName: contact.contactName,
      },
    });
  };

  // Filter contacts by local search query
  const filteredContacts = contacts.filter((c) => {
    const q = filterQuery.toLowerCase();
    const nameMatch = c.contactName?.toLowerCase().includes(q);
    const emailMatch = profiles[c.contactUid]?.email?.toLowerCase().includes(q);
    return nameMatch || emailMatch;
  });

  // Separate contacts into Online and Offline
  const onlineContacts = filteredContacts.filter((c) =>
    isContactOnline(profiles[c.contactUid])
  );
  const offlineContacts = filteredContacts.filter(
    (c) => !isContactOnline(profiles[c.contactUid])
  );

  const existingUids = new Set(contacts.map((c) => c.contactUid));

  return (
    <div className="min-h-screen bg-[#0b141a] text-[#e9edef] flex flex-col">
      {/* Top App Header */}
      <header className="bg-[#111b21] border-b border-[#222e35] px-4 py-3 sticky top-0 z-20 shadow-md">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#00a884]/20 flex items-center justify-center text-[#00a884] shadow-sm">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-[#e9edef] text-base leading-tight">Video Calling</h1>
              <div className="flex items-center space-x-1.5 text-xs text-[#8696a0]">
                <span className="w-2 h-2 rounded-full bg-[#00a884] inline-block animate-pulse" />
                <span>{userProfile?.displayName || currentUser?.displayName || 'Active'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsRingtoneModalOpen(true)}
              title="Ringtone Settings"
              className="flex items-center space-x-1.5 p-2 sm:px-3 sm:py-2 text-[#8696a0] hover:text-[#00a884] hover:bg-[#202c33] rounded-xl transition-colors active:scale-95 cursor-pointer"
            >
              <Music className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-medium">Ringtone</span>
            </button>

            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center space-x-1.5 bg-[#00a884] hover:bg-[#02906f] active:scale-95 text-[#111b21] font-semibold text-xs py-2 px-3.5 rounded-xl transition-all shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Contact</span>
            </button>

            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 text-[#8696a0] hover:text-[#ea0038] hover:bg-[#202c33] rounded-xl transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Push Notification Banner */}
        <NotificationBanner currentUser={currentUser} />

        {/* Navigation Tabs */}
        <div className="flex items-center space-x-2 border-b border-[#222e35] pb-3">
          <button
            onClick={() => setActiveTab('contacts')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'contacts'
                ? 'bg-[#00a884] text-[#111b21] shadow-md shadow-[#00a884]/20'
                : 'text-[#8696a0] hover:text-[#e9edef] hover:bg-[#202c33]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Contacts ({contacts.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'history'
                ? 'bg-[#00a884] text-[#111b21] shadow-md shadow-[#00a884]/20'
                : 'text-[#8696a0] hover:text-[#e9edef] hover:bg-[#202c33]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Recent Calls ({callHistory.length})</span>
          </button>
        </div>

        {activeTab === 'contacts' ? (
          <>
            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Search your contacts..."
                className="w-full bg-[#111b21] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-4 py-2.5 rounded-xl border border-[#222e35] focus:border-[#00a884] focus:outline-none text-sm transition-all shadow-inner"
              />
            </div>

            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center space-y-3">
                <div className="w-8 h-8 border-2 border-[#222e35] border-t-[#00a884] rounded-full animate-spin" />
                <p className="text-xs text-[#8696a0]">Loading contacts...</p>
              </div>
            ) : contacts.length === 0 ? (
              /* Empty State */
              <div className="bg-[#111b21] border border-[#222e35] rounded-2xl p-10 text-center space-y-4 max-w-md mx-auto my-8">
                <div className="w-16 h-16 rounded-full bg-[#202c33] text-[#00a884] flex items-center justify-center mx-auto">
                  <Users className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[#e9edef]">No Contacts Yet</h2>
                  <p className="text-xs text-[#8696a0] max-w-xs mx-auto">
                    Add friends by their registered email or username to start video calling with WebRTC.
                  </p>
                </div>
                <button
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center space-x-2 bg-[#00a884] hover:bg-[#02906f] text-[#111b21] font-semibold text-xs py-2.5 px-4 rounded-xl transition-all shadow-md"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add First Contact</span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Online Contacts Section */}
                <section className="space-y-2.5">
                  <div className="flex items-center space-x-2 px-1 text-xs font-semibold uppercase tracking-wider text-[#00a884]">
                    <Wifi className="w-3.5 h-3.5" />
                    <span>Online ({onlineContacts.length})</span>
                  </div>

                  {onlineContacts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {onlineContacts.map((c) => (
                        <ContactListItem
                          key={c.id}
                          contact={c}
                          userProfile={profiles[c.contactUid]}
                          onStartCall={handleStartCall}
                          onDeleteContact={handleDeleteContact}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#8696a0] italic px-1 py-1">No contacts currently online</p>
                  )}
                </section>

                {/* Offline Contacts Section */}
                <section className="space-y-2.5 pt-2">
                  <div className="flex items-center space-x-2 px-1 text-xs font-semibold uppercase tracking-wider text-[#8696a0]">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>Offline ({offlineContacts.length})</span>
                  </div>

                  {offlineContacts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {offlineContacts.map((c) => (
                        <ContactListItem
                          key={c.id}
                          contact={c}
                          userProfile={profiles[c.contactUid]}
                          onStartCall={handleStartCall}
                          onDeleteContact={handleDeleteContact}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#8696a0] italic px-1 py-1">No offline contacts</p>
                  )}
                </section>
              </div>
            )}
          </>
        ) : (
          /* Recent Call History View */
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8696a0]">
                Call Logs ({callHistory.length})
              </span>
              {callHistory.length > 0 && (
                <button
                  onClick={() => {
                    clearCallHistory(currentUser?.uid);
                    setCallHistory([]);
                  }}
                  className="text-xs text-[#ea0038] hover:underline flex items-center space-x-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>

            {callHistory.length === 0 ? (
              <div className="bg-[#111b21] border border-[#222e35] rounded-2xl p-10 text-center space-y-3">
                <Clock className="w-10 h-10 text-[#8696a0] mx-auto" />
                <p className="text-sm font-semibold text-[#e9edef]">No call history yet</p>
                <p className="text-xs text-[#8696a0]">Completed and missed video calls will appear here.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {callHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-[#111b21] border border-[#222e35]"
                  >
                    <div className="flex items-center space-x-3.5">
                      <div className="w-10 h-10 rounded-full bg-[#202c33] flex items-center justify-center text-[#e9edef] font-bold text-sm">
                        {item.peerName?.[0]?.toUpperCase() || 'C'}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-semibold text-[#e9edef]">{item.peerName}</h4>
                          {item.type === 'outgoing' && (
                            <span className="flex items-center space-x-1 text-[11px] text-[#00a884]">
                              <PhoneOutgoing className="w-3 h-3" />
                              <span>Outgoing</span>
                            </span>
                          )}
                          {item.type === 'incoming' && (
                            <span className="flex items-center space-x-1 text-[11px] text-blue-400">
                              <PhoneIncoming className="w-3 h-3" />
                              <span>Incoming</span>
                            </span>
                          )}
                          {item.type === 'missed' && (
                            <span className="flex items-center space-x-1 text-[11px] text-[#ea0038]">
                              <PhoneMissed className="w-3 h-3" />
                              <span>Missed</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#8696a0] mt-0.5">
                          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {item.duration > 0 && ` • Duration: ${Math.floor(item.duration / 60)}m ${item.duration % 60}s`}
                        </p>
                      </div>
                    </div>

                    {item.peerUid && (
                      <button
                        onClick={() =>
                          handleStartCall({
                            contactUid: item.peerUid,
                            contactName: item.peerName,
                          })
                        }
                        className="p-2 bg-[#00a884]/15 hover:bg-[#00a884] text-[#00a884] hover:text-[#111b21] rounded-xl text-xs font-semibold transition-colors"
                        title="Call Back"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add Contact Modal */}
      <AddContactModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        existingContactUids={existingUids}
      />

      {/* Ringtone Settings Modal */}
      <RingtoneSettingsModal
        isOpen={isRingtoneModalOpen}
        onClose={() => setIsRingtoneModalOpen(false)}
      />
    </div>
  );
}
