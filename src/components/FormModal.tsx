import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../constants/theme';
import { Button, PasswordField, TextField } from './ui';

export interface FormField {
  key: string;
  placeholder: string;
  secure?: boolean;
}

/** Small replacement for the AlertDialog + custom view dialogs (change password, delete account). */
export function FormModal({
  visible,
  title,
  message,
  fields,
  submitLabel,
  destructive,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  fields: FormField[];
  submitLabel: string;
  destructive?: boolean;
  /** Return a message to show it inside the card (the card stays open); return nothing when it worked. */
  onSubmit: (values: Record<string, string>) => Promise<string | void> | string | void;
  onClose: () => void;
}) {
  const t = useTheme();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      setValues({});
      setError('');
    }
  }, [visible]);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const problem = await onSubmit(values);
      if (problem) setError(problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: t.surface }]}>
          <Text style={[styles.title, { color: t.text, marginBottom: message ? 6 : 16 }]}>{title}</Text>
          {!!message && <Text style={{ color: t.textSecondary, fontSize: 13, lineHeight: 18, marginBottom: 16 }}>{message}</Text>}
          {fields.map((f) => {
            const Field = f.secure ? PasswordField : TextField; // password fields get the show/hide eye button
            return (
              <Field
                key={f.key}
                compact
                placeholder={f.placeholder}
                autoCapitalize="none"
                value={values[f.key] ?? ''}
                onChangeText={(v) => {
                  setValues((s) => ({ ...s, [f.key]: v }));
                  setError('');
                }}
              />
            );
          })}
          {!!error && <Text style={{ color: t.danger, fontSize: 13, marginBottom: 10 }}>{error}</Text>}
          <Button compact title={submitLabel} variant={destructive ? 'danger' : 'primary'} loading={busy} onPress={submit} />
          <Button compact title="Cancel" variant="ghost" onPress={onClose} disabled={busy} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  dialog: { borderRadius: 16, padding: 20, width: '100%', maxWidth: 440, alignSelf: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
});
