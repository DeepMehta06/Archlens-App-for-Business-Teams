import { ClipboardCheck, FileSearch, Gavel, GraduationCap, Lock, PencilLine, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

export interface ActivityItem {
  at: string;
  type: string;
  message: string;
  actor?: string;
}

export const ACTIVITY_KINDS = [
  { id: 'scope', label: 'Scope', icon: Lock, match: /^(scope|project|drift)/ },
  { id: 'analysis', label: 'Analyses and scenarios', icon: FileSearch, match: /^(analysis|simulator|reply)/ },
  { id: 'decision', label: 'Decisions', icon: Gavel, match: /^(decision|jira|client)/ },
  { id: 'assessment', label: 'Assessments', icon: ClipboardCheck, match: /^assessment/ },
  { id: 'learning', label: 'Learning', icon: GraduationCap, match: /^learning/ },
  { id: 'team', label: 'Team', icon: Users, match: /^(team|skill)/ },
];

export const kindOf = (type: string) => ACTIVITY_KINDS.find((k) => k.match.test(type));

export function Feed({ items }: { items: ActivityItem[] }) {
  const team = useAsync(() => api('team'), []);
  const names = new Map<string, string>((team.data?.jiraUsers ?? []).map((u: any) => [u.accountId, u.displayName]));
  return (
    <ol className="feed">
      {items.map((a, i) => {
        const Icon = kindOf(a.type)?.icon ?? PencilLine;
        return (
          <li key={`${a.at}-${i}`}>
            <span className="feed-icon"><Icon /></span>
            <span>
              {a.message}
              {a.actor && <span className="block text-xs text-muted-foreground">{names.get(a.actor) ?? a.actor}</span>}
            </span>
            <time dateTime={a.at}>{when(a.at)}</time>
          </li>
        );
      })}
    </ol>
  );
}
