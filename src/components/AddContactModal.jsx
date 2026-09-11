import React, { useState } from 'react';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { X, Search, UserPlus, Check, AlertCircle, User } from 'lucide-react';

export default function AddContactModal({ isOpen, onClose, existingContactUids }) {
  const { currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState('');
  const [addedUids, setAddedUids] = useState(new Set());

  if (!isOpen) return null;

  const handleSearch = async (e) => {
    e.preventDefault();
    const queryTerm = searchTerm.trim().toLowerCase();
    if (!queryTerm) return;

    setError('');
    setSearching(true);
    setHasSearched(true);
    setResults([]);

    try {
      const usersRef = collection(db, 'users');
      // Query 1: exact email match
      const emailQuery = query(usersRef, where('email', '==', queryTerm));
      // Query 2: usernameLower match
      const usernameQuery = query(usersRef, where('usernameLower', '==', queryTerm));

      const [emailSnapshot, usernameSnapshot] = await Promise.all([
        getDocs(emailQuery),
        getDocs(usernameQuery),
      ]);

      const foundMap = new Map();
      emailSnapshot.forEach((docSnap) => {
        foundMap.set(docSnap.id, { uid: docSnap.id, ...docSnap.data() });
      });
      usernameSnapshot.forEach((docSnap) => {
        foundMap.set(docSnap.id, { uid: docSnap.id, ...docSnap.data() });
      });

      // Filter out self
      const list = Array.from(foundMap.values()).filter((u) => u.uid !== currentUser?.uid);
      setResults(list);
    } catch (err) {
      console.error('Error searching users:', err);
      setError('Failed to search users. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddContact = async (userToAdd) => {
    try {
      await addDoc(collection(db, 'contacts'), {
        ownerId: currentUser.uid,
        contactUid: userToAdd.uid,
        contactName: userToAdd.displayName || userToAdd.email,
        addedAt: serverTimestamp(),
      });
      setAddedUids((prev) => new Set([...prev, userToAdd.uid]));
    } catch (err) {
      console.error('Error adding contact:', err);
      setError('Could not add contact: ' + err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md bg-[#111b21] border border-[#222e35] rounded-2xl p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-[#00a884]/15 text-[#00a884]">
              <UserPlus className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#e9edef]">Add New Contact</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#202c33] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSearch} className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by email or username..."
              className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-24 py-2.5 rounded-xl border border-transparent focus:border-[#00a884] focus:outline-none transition-all text-sm"
              autoFocus
            />
            <button
              type="submit"
              disabled={searching || !searchTerm.trim()}
              className="absolute right-1.5 top-1.5 bottom-1.5 px-3 bg-[#00a884] hover:bg-[#02906f] text-[#111b21] text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors"
            >
              {searching ? '...' : 'Search'}
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-[#ea0038]/10 border border-[#ea0038]/30 flex items-center space-x-2.5 text-[#ea0038] text-xs">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Results List */}
        <div className="min-h-[140px] max-h-[260px] overflow-y-auto space-y-2 pr-1">
          {hasSearched && results.length === 0 && !searching && (
            <div className="text-center py-8 text-[#8696a0] text-sm">
              No registered user found matching "{searchTerm}"
            </div>
          )}

          {results.map((user) => {
            const isAlreadyContact = existingContactUids?.has(user.uid) || addedUids.has(user.uid);

            return (
              <div
                key={user.uid}
                className="flex items-center justify-between p-3 rounded-xl bg-[#202c33]/50 border border-[#222e35] hover:border-[#00a884]/40 transition-all"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#00a884]/20 text-[#00a884] flex items-center justify-center font-bold text-sm flex-shrink-0">
                    {user.displayName?.[0]?.toUpperCase() || <User className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#e9edef] truncate">{user.displayName}</p>
                    <p className="text-xs text-[#8696a0] truncate">{user.email}</p>
                  </div>
                </div>

                {isAlreadyContact ? (
                  <span className="flex items-center space-x-1 text-xs font-medium text-[#00a884] bg-[#00a884]/15 px-2.5 py-1.5 rounded-lg flex-shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    <span>Added</span>
                  </span>
                ) : (
                  <button
                    onClick={() => handleAddContact(user)}
                    className="flex items-center space-x-1 text-xs font-semibold text-[#111b21] bg-[#00a884] hover:bg-[#02906f] px-3 py-1.5 rounded-lg transition-colors flex-shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
