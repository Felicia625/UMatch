import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { rightClick } from '../utils/rightClick';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { useDialog } from './AppDialog';
import { useTheme } from '../constants/theme';
import { useAuth } from '../providers/AuthProvider';
import { deleteMessage, editMessage, sendMessage, setPinned, subscribeToChat } from '../services/chat';
import { canChat } from '../services/matches';
import { setActiveChat } from '../services/notifications';
import { StarterChips } from '../components/StarterChips';
import { getUser } from '../services/users';
import { Message, UserProfile } from '../types';
import { dayKey, formatDayLabel, formatTime } from '../utils/dates';

/**
 * Port of ChatFragment + ChatAdapter: real-time messages, reply, edit, delete, pin.
 * Used full screen on phones (route /chat/[matchId], header in the navigation bar) and as the right-hand panel on wide
 * screens (`embedded`, which draws its own header and calls onClose instead of going back).
 */
export const PANEL_HEADER_HEIGHT = 56;

export function ChatView({ matchId, embedded = false, onClose }: { matchId: string; embedded?: boolean; onClose?: () => void }) {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const router = useRouter();
  const { dialog, ask, notify } = useDialog();
  const { user } = useAuth();
  const myId = user?.uid ?? '';
  const leave = () => (embedded && onClose ? onClose() : router.back());
  const partnerId = matchId?.split('_').find((p) => p !== myId);

  // Tells the notification watcher this conversation is on screen.
  useEffect(() => {
    setActiveChat(matchId ?? null);
    return () => setActiveChat(null);
  }, [matchId]);

  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoaded, setMessagesLoaded] = useState(false); // so "Ide pembuka" never flashes in a chat that has history
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menuFor, setMenuFor] = useState<Message | null>(null);

  // Same gate as ChatFragment.checkIfBlocked(): still a mutual match and nobody is blocked.
  useEffect(() => {
    if (!myId || !partnerId) return;
    let cancelled = false;
    (async () => {
      try {
        const [result, profile] = await Promise.all([canChat(myId, partnerId), getUser(partnerId)]);
        if (cancelled) return;
        if (!result.ok) {
          // Leave once the message is acknowledged; leaving at once would take the dialog away with the screen.
          ask({ title: result.reason, icon: 'ban-outline', onConfirm: leave });
          return;
        }
        setPartner(profile);
        setAllowed(true);
      } catch (e) {
        console.warn('Chat gate failed', e);
        if (!cancelled) {
          ask({ title: 'Could not open chat', message: 'Check your connection and try again.', icon: 'alert-circle-outline', onConfirm: leave });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [myId, partnerId]); // eslint-disable-line react-hooks/exhaustive-deps -- leave() only depends on stable props

  useEffect(() => {
    if (!allowed || !matchId) return;
    return subscribeToChat(
      matchId,
      (list) => {
        setMessages(list);
        setMessagesLoaded(true);
      },
      (e) => console.warn('Chat listener failed', e),
    );
  }, [allowed, matchId]);

  const pinned = useMemo(() => messages.filter((m) => m.pinned), [messages]);
  // Inverted list: newest first, so the chat opens at the bottom and the keyboard behaves.
  // Pinned messages stay in the conversation too (marked with a pin) and are also listed in the bar at the top.
  // A day heading is its own row, placed right after the first message of that day in this newest-first list, which puts it
  // above that message on screen. (Putting it inside the message's own row drew it below the message.)
  const rows = useMemo<ChatRow[]>(() => {
    const newestFirst = [...messages].reverse();
    const out: ChatRow[] = [];
    newestFirst.forEach((m, i) => {
      out.push({ kind: 'message', message: m });
      const older = newestFirst[i + 1];
      if (!older || dayKey(older.timestamp) !== dayKey(m.timestamp)) {
        out.push({ kind: 'day', key: `day-${dayKey(m.timestamp)}`, label: formatDayLabel(m.timestamp) });
      }
    });
    return out;
  }, [messages]);

  function onSend() {
    const body = text.trim();
    if (!body || !matchId) return;
    const editTarget = editing;
    const replyTarget = replyTo;
    setText('');
    setEditing(null);
    setReplyTo(null);
    const job = editTarget ? editMessage(matchId, editTarget.id, body) : sendMessage(matchId, myId, body, replyTarget ?? undefined);
    job.catch(() => notify(editTarget ? 'Failed to edit message' : 'Failed to send message', 'Check your connection and try again.', 'alert-circle-outline'));
  }

  function cancelComposer() {
    if (editing) setText('');
    setEditing(null);
    setReplyTo(null);
  }

  function confirmDelete(m: Message) {
    ask({
      title: 'Delete message?',
      message: 'This removes the message for both of you.',
      icon: 'trash-outline',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: () => deleteMessage(matchId, m.id).catch(() => notify('Failed to delete', 'Check your connection and try again.', 'alert-circle-outline')),
    });
  }

  const menuOptions = menuFor
    ? [
        { label: 'Copy', run: () => Clipboard.setStringAsync(menuFor.text).catch(() => notify('Could not copy', undefined, 'alert-circle-outline')) },
        { label: 'Reply', run: () => { setEditing(null); setReplyTo(menuFor); } },
        { label: menuFor.pinned ? 'Unpin' : 'Pin', run: () => setPinned(matchId, menuFor.id, !menuFor.pinned).catch(() => notify('Failed to update', 'Check your connection and try again.', 'alert-circle-outline')) },
        ...(menuFor.senderId === myId
          ? [
              { label: 'Edit', run: () => { setReplyTo(null); setEditing(menuFor); setText(menuFor.text); } },
              { label: 'Delete', run: () => confirmDelete(menuFor), danger: true },
            ]
          : []),
      ]
    : [];

  // Username, never the full name (the full name is private).
  const PartnerTitle = () => (
    <Pressable onPress={() => partnerId && router.push(`/profile/${partnerId}`)} style={styles.headerPartner}>
      <Avatar uri={partner?.photoUrl} name={partner?.username} size={34} />
      <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
        {partner?.username ?? ' '}
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView edges={embedded ? [] : ['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      {embedded ? (
        <View style={[styles.panelHeader, { backgroundColor: t.primary, paddingTop: insets.top, minHeight: PANEL_HEADER_HEIGHT + insets.top }]}>
          <PartnerTitle />
        </View>
      ) : (
        <Stack.Screen options={{ headerTitle: () => <PartnerTitle /> }} />
      )}

      {pinned.length > 0 && (
        <View style={[styles.pinnedBar, { backgroundColor: t.surfaceVariant, borderColor: t.outline }]}>
          <ScrollView>
            {pinned.map((m) => (
              <Pressable key={m.id} onLongPress={() => setMenuFor(m)} {...rightClick(() => setMenuFor(m))} style={{ paddingVertical: 4 }}>
                <Text style={{ color: t.text }} numberOfLines={2}>
                  📌 {m.text}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <FlatList
          data={rows}
          inverted
          keyExtractor={(row) => (row.kind === 'day' ? row.key : row.message.id)}
          contentContainerStyle={{ padding: 12 }}
          renderItem={({ item }) =>
            item.kind === 'day' ? (
              <DaySeparator label={item.label} />
            ) : (
              <Bubble message={item.message} mine={item.message.senderId === myId} onLongPress={() => setMenuFor(item.message)} />
            )
          }
        />

        {messagesLoaded && messages.length === 0 && allowed && partner && myId ? (
          <StarterChips matchId={matchId} myId={myId} partner={partner} onPick={setText} />
        ) : null}

        {(replyTo || editing) && (
          <View style={[styles.composerNote, { backgroundColor: t.surfaceVariant, borderColor: t.outline }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.primary, fontWeight: '700', fontSize: 12 }}>{editing ? 'Editing message' : 'Replying to'}</Text>
              <Text style={{ color: t.textSecondary }} numberOfLines={1}>
                {(editing ?? replyTo)?.text}
              </Text>
            </View>
            <Pressable onPress={cancelComposer} hitSlop={10} accessibilityLabel="Cancel">
              <Ionicons name="close" size={22} color={t.textSecondary} />
            </Pressable>
          </View>
        )}

        <View style={[styles.composer, { borderColor: t.outline, backgroundColor: t.surface }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={editing ? 'Editing message...' : 'Type a message...'}
            placeholderTextColor={t.textSecondary}
            multiline
            maxLength={2000} // the same limit the Firestore rules enforce
            // Website / desktop: Enter sends, Shift+Enter adds a new line. Phones keep Enter as a new line.
            onKeyPress={
              Platform.OS === 'web'
                ? (e) => {
                    const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean };
                    if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) {
                      (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                      if (text.trim() && allowed) onSend();
                    }
                  }
                : undefined
            }
            style={[styles.input, { color: t.text, backgroundColor: t.surfaceVariant }]}
          />
          <Pressable
            onPress={onSend}
            disabled={!text.trim() || !allowed}
            style={[styles.send, { backgroundColor: t.primary, opacity: text.trim() && allowed ? 1 : 0.5 }]}
            accessibilityLabel="Send"
          >
            <Ionicons name={editing ? 'checkmark' : 'send'} size={20} color={t.onPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={!!menuFor} transparent animationType="fade" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)}>
          <View style={[styles.menu, { backgroundColor: t.surface }]}>
            {menuOptions.map((o) => (
              <Pressable
                key={o.label}
                style={styles.menuRow}
                onPress={() => {
                  setMenuFor(null);
                  // iOS cannot open the next dialog while this menu is still fading out.
                  if (Platform.OS === 'ios') setTimeout(o.run, 350);
                  else o.run();
                }}
              >
                <Text style={{ color: o.danger ? t.danger : t.text, fontSize: 16 }}>{o.label}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.menuRow} onPress={() => setMenuFor(null)}>
              <Text style={{ color: t.textSecondary, fontSize: 16 }}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
      {dialog}
    </SafeAreaView>
  );
}

type ChatRow = { kind: 'message'; message: Message } | { kind: 'day'; key: string; label: string };

function DaySeparator({ label }: { label: string }) {
  const t = useTheme();
  return (
    <View style={styles.dayRow} accessibilityRole="header">
      <View style={[styles.dayPill, { backgroundColor: t.surfaceVariant }]}>
        <Text style={{ color: t.textSecondary, fontSize: 12, fontWeight: '600' }}>{label}</Text>
      </View>
    </View>
  );
}

function Bubble({ message, mine, onLongPress }: { message: Message; mine: boolean; onLongPress: () => void }) {
  const t = useTheme();
  const textColor = mine ? t.onPrimary : t.text;
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginVertical: 3 }}>
      <Pressable
        onLongPress={onLongPress}
        {...rightClick(onLongPress)}
        style={[styles.bubble, mine ? { backgroundColor: t.primary, borderBottomRightRadius: 4 } : { backgroundColor: t.surface, borderBottomLeftRadius: 4 }]}
      >
        {!!message.replyText && (
          <View style={[styles.quote, { borderColor: mine ? '#FFFFFF99' : t.primary }]}>
            <Text style={{ color: mine ? '#FFFFFFCC' : t.textSecondary }} numberOfLines={2}>
              {message.replyText}
            </Text>
          </View>
        )}
        <Text style={{ color: textColor, fontSize: 16 }}>{message.text}</Text>
        <Text style={{ color: mine ? '#FFFFFFB3' : t.textSecondary, fontSize: 11, alignSelf: 'flex-end', marginTop: 2 }}>
          {message.pinned ? '📌 ' : ''}
          {message.edited ? 'edited · ' : ''}
          {formatTime(message.timestamp)}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same height as the title bar of the list on its left, so the two line up.
  panelHeader: { paddingHorizontal: 16, justifyContent: 'center' },
  headerPartner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pinnedBar: { maxHeight: 110, paddingHorizontal: 16, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  dayRow: { alignItems: 'center', marginVertical: 12 },
  dayPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  quote: { borderLeftWidth: 3, paddingLeft: 8, marginBottom: 6 },
  composerNote: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, maxHeight: 120, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 40 },
  menu: { borderRadius: 16, paddingVertical: 8, width: '100%', maxWidth: 360, alignSelf: 'center' },
  menuRow: { paddingHorizontal: 20, paddingVertical: 14 },
});
