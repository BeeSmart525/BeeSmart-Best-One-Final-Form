// lovable-components/TeamSettings.tsx
// Team member management + invite form + pending invites

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { UserPlus, Trash2, Clock, User } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const ROLE_CONFIG = {
  owner:       { label: "Owner",      className: "bg-purple-100 text-purple-700" },
  manager:     { label: "Manager",    className: "bg-blue-100 text-blue-700" },
  front_desk:  { label: "Front Desk", className: "bg-gray-100 text-gray-700" },
};

interface Member {
  id: string;
  user_id: string | null;
  role: keyof typeof ROLE_CONFIG;
  invited_email: string;
  accepted_at: string | null;
  created_at: string;
}

interface Props {
  businessId: string;
  currentUserId: string;
  isOwner: boolean;
}

export default function TeamSettings({ businessId, currentUserId, isOwner }: Props) {
  const [members, setMembers]     = useState<Member[]>([]);
  const [inviteForm, setInviteForm] = useState({ email: "", role: "front_desk" });
  const [inviting, setInviting]   = useState(false);
  const [removing, setRemoving]   = useState<string | null>(null);

  useEffect(() => { fetchMembers(); }, [businessId]);

  async function fetchMembers() {
    const { data } = await supabase
      .from("business_members")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at");
    setMembers(data ?? []);
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteForm.email) return;
    setInviting(true);

    const { error } = await supabase.from("business_members").insert({
      business_id:   businessId,
      invited_email: inviteForm.email,
      role:          inviteForm.role,
    });

    setInviting(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Invite sent!", description: `${inviteForm.email} invited as ${inviteForm.role}` });
    setInviteForm({ email: "", role: "front_desk" });
    fetchMembers();
  }

  async function removeMember(memberId: string) {
    setRemoving(memberId);
    await supabase.from("business_members").delete().eq("id", memberId);
    setRemoving(null);
    toast({ title: "Member removed" });
    fetchMembers();
  }

  const accepted = members.filter((m) => m.accepted_at);
  const pending  = members.filter((m) => !m.accepted_at);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Team</h2>
        <p className="text-sm text-muted-foreground">
          Manage who has access to your Bee Smart account.
        </p>
      </div>

      {/* Current members */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Active Members ({accepted.length})
        </h3>
        {accepted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No team members yet.</p>
        ) : (
          <div className="space-y-2">
            {accepted.map((m) => {
              const roleCfg = ROLE_CONFIG[m.role];
              return (
                <div key={m.id} className="flex items-center gap-3 p-3 rounded-lg border">
                  <User className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1">
                    <div className="text-sm font-medium">{m.invited_email}</div>
                    <div className="text-xs text-muted-foreground">
                      Joined {new Date(m.accepted_at!).toLocaleDateString()}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${roleCfg.className}`}>
                    {roleCfg.label}
                  </span>
                  {isOwner && m.user_id !== currentUserId && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => removeMember(m.id)}
                      disabled={removing === m.id}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pending invites */}
      {pending.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Pending Invites ({pending.length})
          </h3>
          <div className="space-y-2">
            {pending.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3 rounded-lg border border-dashed bg-muted/20">
                <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1">
                  <div className="text-sm">{m.invited_email}</div>
                  <div className="text-xs text-muted-foreground">
                    Invited {new Date(m.created_at).toLocaleDateString()}
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">Pending</Badge>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_CONFIG[m.role].className}`}>
                  {ROLE_CONFIG[m.role].label}
                </span>
                {isOwner && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => removeMember(m.id)}
                    disabled={removing === m.id}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite form (owner only) */}
      {isOwner && (
        <form onSubmit={sendInvite} className="space-y-3 p-4 rounded-lg border bg-muted/20">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <UserPlus className="h-4 w-4" />
            Invite Team Member
          </h3>
          <div className="flex gap-3">
            <Input
              type="email"
              placeholder="Email address"
              value={inviteForm.email}
              onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
              required
              className="flex-1"
            />
            <Select
              value={inviteForm.role}
              onValueChange={(v) => setInviteForm((f) => ({ ...f, role: v }))}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="front_desk">Front Desk</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" disabled={inviting}>
              {inviting ? "Sending…" : "Invite"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            An invitation email will be sent. They'll need to sign up to accept.
          </p>
        </form>
      )}
    </div>
  );
}
