import React from 'react';
import { Video, Trash2, User } from 'lucide-react';
import { isContactOnline } from '../hooks/usePresence';

export default function ContactListItem({ contact, userProfile, onStartCall, onDeleteContact }) {
  const online = isContactOnline(userProfile);

  const formatLastSeen = (timestamp) => {
    if (!timestamp) return 'Offline';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#111b21] border border-[#222e35] hover:border-[#00a884]/30 transition-all group">
      {/* Contact Info & Avatar */}
      <div className="flex items-center space-x-3.5 min-w-0">
        {/* Avatar with live presence indicator */}
        <div className="relative flex-shrink-0">
          <div className="w-12 h-12 rounded-full bg-[#202c33] border border-[#222e35] text-[#00a884] flex items-center justify-center font-bold text-base">
            {contact.contactName?.[0]?.toUpperCase() || <User className="w-6 h-6" />}
          </div>
          {/* Status Badge Indicator */}
          <span
            className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[#111b21] ${
              online ? 'bg-[#00a884] ring-2 ring-[#00a884]/30' : 'bg-[#8696a0]'
            }`}
          />
        </div>

        {/* Text */}
        <div className="min-w-0">
          <h3 className="font-semibold text-[#e9edef] text-sm truncate">{contact.contactName}</h3>
          <div className="flex items-center space-x-2 text-xs">
            {online ? (
              <span className="text-[#00a884] font-medium flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00a884] animate-pulse inline-block" />
                <span>Online</span>
              </span>
            ) : (
              <span className="text-[#8696a0]">
                Last seen {formatLastSeen(userProfile?.lastSeen)}
              </span>
            )}
            {userProfile?.email && (
              <>
                <span className="text-[#222e35]">•</span>
                <span className="text-[#8696a0] truncate max-w-[150px]">{userProfile.email}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center space-x-1.5 flex-shrink-0">
        {/* Video Call Button */}
        <button
          onClick={() => onStartCall?.(contact)}
          title={`Call ${contact.contactName}`}
          className="flex items-center space-x-1.5 bg-[#00a884]/15 hover:bg-[#00a884] text-[#00a884] hover:text-[#111b21] px-3.5 py-2 rounded-xl text-xs font-semibold transition-all group-hover:shadow-md"
        >
          <Video className="w-4 h-4" />
          <span className="hidden sm:inline">Call</span>
        </button>

        {/* Delete Contact Button */}
        <button
          onClick={() => onDeleteContact?.(contact.id)}
          title="Remove contact"
          className="p-2 text-[#8696a0] hover:text-[#ea0038] hover:bg-[#202c33] rounded-xl transition-colors opacity-60 group-hover:opacity-100"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
