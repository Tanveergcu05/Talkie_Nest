import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { adminApi } from '../api';
import { DataTable, inputClass, Loader, Pagination, Panel, Tabs, Avatar } from '../components/ui';
import { UserBadges } from '../components/UserPanel';
import { useAdmin, useLoad } from '../context';
import { formatNumber, timeAgo } from '../format';

const PAGE_SIZE = 50;

const FILTERS = {
  all: {},
  online: { online: 'true' },
  banned: { flagged: 'true' },
  reported: { reported: 'true' },
  verified: { verified: 'true' },
} satisfies Record<string, Record<string, string>>;
type Filter = keyof typeof FILTERS;

const LABELS: Record<Filter, string> = {
  all: 'All', online: 'Online', banned: 'Banned', reported: 'Reported', verified: 'Verified',
};

export default function UsersPage({ query }: { query: URLSearchParams }) {
  const { openUser, navigate } = useAdmin();
  const asked = query.get('filter') ?? 'all';
  const filter = (asked in FILTERS ? asked : 'all') as Filter;
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(text.trim()); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => setPage(0), [filter, sort]);

  const params = {
    ...FILTERS[filter], search, sort, limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE),
  };
  const users = useLoad(JSON.stringify(params), () => adminApi.getUsers(params));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input
            type="search"
            aria-label="Search users"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Name, Talkie ID or phone number"
            className={`${inputClass} pl-10`}
          />
        </div>
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)} className={`${inputClass} sm:w-52`}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="balance">Most coins now</option>
          <option value="purchased">Most coins bought</option>
        </select>
      </div>
      <Tabs
        value={filter}
        onChange={(f) => navigate('users', f === 'all' ? '' : `filter=${f}`)}
        items={(Object.keys(FILTERS) as Filter[]).map((id) => ({ id, label: LABELS[id] }))}
      />
      <Panel>
        <Loader of={users}>
          {({ users: rows, total }) => (
            <>
              <DataTable
                rows={rows}
                empty={search ? `Nobody found for "${search}"` : 'No users here'}
                columns={[
                  {
                    header: 'User',
                    cell: (u) => (
                      <button type="button" onClick={() => openUser(u.id)} className="group flex items-center gap-3 text-left min-w-0">
                        <Avatar name={u.displayName} src={u.avatarUri} />
                        <span className="min-w-0">
                          <span className="block font-medium truncate group-hover:underline">{u.displayName}</span>
                          <span className="block text-xs text-soft font-mono">{u.userId}</span>
                        </span>
                      </button>
                    ),
                  },
                  { header: 'Status', cell: (u) => <UserBadges user={u} /> },
                  { header: 'Coins now', cell: (u) => formatNumber(u.coinsBalance), className: 'tabular-nums' },
                  { header: 'Bought', cell: (u) => formatNumber(u.purchasedCoinsTotal), className: 'tabular-nums' },
                  { header: 'Joined', cell: (u) => <span className="text-soft">{u.createdAt ? timeAgo(u.createdAt) : ''}</span> },
                ]}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
            </>
          )}
        </Loader>
      </Panel>
    </div>
  );
}
