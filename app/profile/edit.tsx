import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { setLeaveGuard } from '../../src/utils/leaveGuard';
import { useDialog } from '../../src/components/AppDialog';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, HEADER_EDGES, OptionPicker, Screen, TextField } from '../../src/components/ui';
import { GENDERS, MAJORS, MIN_AGE, schoolYearOptions } from '../../src/constants/options';
import { PersonPlaceholder } from '../../src/components/Avatar';
import { BirthDateField } from '../../src/components/BirthDateField';
import { FriendModeSwitch } from '../../src/components/FriendModeSwitch';
import { PreferenceFields } from '../../src/components/PreferenceFields';
import { useTheme } from '../../src/constants/theme';
import { useAuth } from '../../src/providers/AuthProvider';
import { friendlyAuthError } from '../../src/services/auth';
import { ageFromBirthDate } from '../../src/utils/age';
import { oppositeGender } from '../../src/utils/preferences';
import { uploadProfilePhoto } from '../../src/services/uploads';
import { getAccount, getUser, moveToPrivateAccount, updateAccount, updateUser } from '../../src/services/users';
import { MajorCode, PrivateAccount, Preferences, UserProfile } from '../../src/types';

const majorOptions = MAJORS.map((m) => ({ value: m.code, label: m.label }));

// Port of ProfileEditActivity. Email and gender are read-only, like before.
// Not ported yet: the on-device photo check. New photos are saved with photoVerified = false until verification is rebuilt.
export default function EditProfile() {
  const t = useTheme();
  const { dialog, ask, notify } = useDialog();
  const router = useRouter();
  const navigation = useNavigation();
  const { user } = useAuth();

  const [loaded, setLoaded] = useState<UserProfile | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null); // email and birth date: private, only the owner can read them
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null); // newly picked photo, not uploaded yet
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [friendFirst, setFriendFirst] = useState(false);
  const [schoolyear, setSchoolyear] = useState('');
  const [major, setMajor] = useState('');
  const [prefs, setPrefs] = useState<Preferences>({ gender: 'F', yearPreferences: 'All', majorPreferences: [] });

  // Unsaved changes: compare the form with what was loaded. Leaving (header back, Android back, swipe back) is
  // intercepted and a dialog offers Keep Editing / Discard Changes. A modal is used instead of Alert.alert so it also
  // works on the web build.
  const dirty =
    !!loaded &&
    (!!photo ||
      username !== loaded.username ||
      bio !== loaded.bio ||
      birthDate !== (account?.birthDate ?? '') ||
      friendFirst !== loaded.friendFirst ||
      schoolyear !== loaded.schoolyear ||
      major !== (loaded.major ?? '') ||
      JSON.stringify(prefs) !== JSON.stringify(loaded.preference));
  const skipGuard = useRef(false);
  const [pendingLeave, setPendingLeave] = useState<{ type: string } | null>(null);
  const [pendingGo, setPendingGo] = useState<(() => void) | null>(null); // a leave started from the app's own back button / navigation rail

  // The title bar's back button and the desktop navigation rail ask through this guard while there are unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const guard = (proceed: () => void) => setPendingGo(() => proceed);
    setLeaveGuard(guard);
    return () => setLeaveGuard(null);
  }, [dirty]);

  // The navigator's own "about to leave" event (Android back button / gesture). Typed by hand because the router's
  // navigation type does not list this event.
  useEffect(() => {
    type BeforeRemove = { preventDefault: () => void; data: { action: { type: string } } };
    const nav = navigation as unknown as {
      addListener: (type: 'beforeRemove', cb: (e: BeforeRemove) => void) => () => void;
    };
    return nav.addListener('beforeRemove', (e) => {
      if (skipGuard.current || !dirty) return;
      e.preventDefault();
      setPendingLeave(e.data.action);
    });
  }, [navigation, dirty]);

  // Website: refreshing, closing the tab or typing another address leaves the app without going through the navigator,
  // so the browser's own "changes may not be saved" warning is used for those. The listener is registered once and
  // reads the latest state from a ref, so it never depends on an effect re-running in time.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current || skipGuard.current) return;
      e.preventDefault();
      e.returnValue = ''; // required by some browsers to show the prompt
      return '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function discardAndLeave() {
    skipGuard.current = true;
    if (pendingGo) {
      const go = pendingGo;
      setLeaveGuard(null);
      setPendingGo(null);
      go();
      return;
    }
    if (!pendingLeave) return;
    navigation.dispatch(pendingLeave as never);
    setPendingLeave(null);
  }

  function keepEditing() {
    setPendingLeave(null);
    setPendingGo(null);
  }

  useEffect(() => {
    if (!user) return;
    // moveToPrivateAccount first: an old account may still keep its email and birth date in the public profile.
    moveToPrivateAccount(user.uid, user.email)
      .catch(() => undefined)
      .then(() => Promise.all([getUser(user.uid), getAccount(user.uid)]))
      .then(([p, acc]) => {
        if (!p || !acc) return notify('User data not found', undefined, 'alert-circle-outline');
        setLoaded(p);
        setAccount(acc);
        setUsername(p.username);
        setBio(p.bio);
        setBirthDate(acc.birthDate ?? '');
        setFriendFirst(p.friendFirst);
        setSchoolyear(p.schoolyear);
        setMajor(p.major ?? '');
        setPrefs(p.preference);
      })
      .catch(() => notify('Failed to load profile', 'Check your connection and try again.', 'alert-circle-outline'));
  }, [user]);

  function choosePhotoSource() {
    ask({
      title: 'Choose Photo Source',
      icon: 'image-outline',
      confirmLabel: 'Gallery',
      onConfirm: openGallery,
      secondaryLabel: 'Camera',
      onSecondary: openCamera,
      cancelLabel: 'Cancel',
    });
  }

  // The browser's file dialog lets people pick any file (a PDF, say) even though only images are asked for, and the
  // picker then throws. Any such failure ends up as a normal message instead of an unhandled error.
  function pickerFailed(e: unknown) {
    console.warn('Photo picker failed', e);
    notify('That file cannot be used', 'Please choose a JPG, PNG or WebP photo.', 'image-outline');
  }

  async function openGallery() {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
      if (!res.canceled) acceptPicked(res.assets[0]);
    } catch (e) {
      pickerFailed(e);
    }
  }

  function acceptPicked(asset: ImagePicker.ImagePickerAsset) {
    if (asset.mimeType && !['image/jpeg', 'image/png', 'image/webp'].includes(asset.mimeType)) return pickerFailed(asset.mimeType);
    if (!asset.base64) return notify('Could not read that photo', 'Please pick a different one.', 'image-outline');
    setPhoto({ uri: asset.uri, base64: asset.base64 });
  }

  async function openCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return notify('Camera permission required', 'Allow camera access in your device settings to take a photo.', 'camera-outline');
    try {
      const res = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
      if (!res.canceled) acceptPicked(res.assets[0]);
    } catch (e) {
      pickerFailed(e);
    }
  }

  async function onSave() {
    if (!user || !loaded) return;
    const age = ageFromBirthDate(birthDate);
    if (age === null) return notify('Check your details', 'Please enter your date of birth.', 'alert-circle-outline');
    if (age < MIN_AGE) return notify('Check your details', `Minimum age is ${MIN_AGE}.`, 'alert-circle-outline');
    if (!username.trim()) return notify('Check your details', 'Username is required.', 'alert-circle-outline');

    setSaving(true);
    let photoUrl: string | undefined;
    if (photo) {
      try {
        photoUrl = await uploadProfilePhoto(photo.base64);
      } catch (e) {
        setSaving(false);
        return notify('Photo upload failed', friendlyAuthError(e), 'alert-circle-outline');
      }
    }
    try {
      const patch: Parameters<typeof updateUser>[1] = {
        username: username.trim(),
        bio: bio.trim(),
        age, // public number; the birth date itself is saved in the private document below
        friendFirst,
        schoolyear,
        major: (major || undefined) as MajorCode | undefined,
        preference: { ...prefs, gender: oppositeGender(loaded.gender) },
      };
      if (!patch.major) delete patch.major; // Firestore rejects undefined values
      if (photoUrl) {
        patch.photoUrl = photoUrl;
        patch.photoVerified = false;
      }
      await updateAccount(user.uid, { birthDate });
      await updateUser(user.uid, patch);
      skipGuard.current = true;
      router.back();
    } catch (e) {
      notify('Failed to update profile', friendlyAuthError(e), 'alert-circle-outline');
    } finally {
      setSaving(false);
    }
  }

  // The intake years follow the calendar; keep the saved one in the list even when it has dropped out of the window.
  const yearOptions = Array.from(new Set([...(schoolyear ? [schoolyear] : []), ...schoolYearOptions()]))
    .sort()
    .map((y) => ({ value: y, label: y }));
  const shownPhoto = photo?.uri ?? loaded?.photoUrl;

  return (
    <Screen edges={HEADER_EDGES}>
      {!loaded ? (
        <ActivityIndicator color={t.primary} style={{ marginTop: 32 }} />
      ) : (
        <>
          <Pressable onPress={choosePhotoSource} style={{ alignItems: 'center', marginBottom: 16 }} accessibilityRole="button">
            {shownPhoto ? (
              <Image source={{ uri: shownPhoto }} style={styles.photo} contentFit="cover" />
            ) : (
              <PersonPlaceholder style={styles.photo} iconSize={76} />
            )}
            <Text style={{ color: t.primary, fontWeight: '600', marginTop: 8 }}>Change photo</Text>
          </Pressable>

          <FriendModeSwitch value={friendFirst} onChange={setFriendFirst} />
          <TextField placeholder="Username" value={username} onChangeText={setUsername} autoCapitalize="none" />
          <TextField value={account?.name ?? ''} editable={false} style={{ opacity: 0.6 }} />
          <Text style={{ color: t.textSecondary, fontSize: 12, marginTop: -6, marginBottom: 12 }}>
            Your full name is set from your email and can't be changed.
          </Text>
          <TextField placeholder="Bio" value={bio} onChangeText={setBio} multiline style={{ height: 96, paddingTop: 14, textAlignVertical: 'top' }} />
          <BirthDateField value={birthDate} onChange={setBirthDate} />
          <OptionPicker label="School year" value={schoolyear} onChange={setSchoolyear} options={yearOptions} />
          <OptionPicker label="Major" value={major} onChange={setMajor} options={majorOptions} />
          <TextField value={account?.email ?? ''} editable={false} style={{ opacity: 0.6 }} />
          <TextField value={GENDERS.find((g) => g.code === loaded.gender)?.label ?? ''} editable={false} style={{ opacity: 0.6 }} />

          <Text style={[styles.section, { color: t.primary }]}>I want to connect with</Text>
          <PreferenceFields value={prefs} onChange={setPrefs} />

          {dirty && (
            <Text style={{ color: t.danger, fontSize: 13, textAlign: 'center', marginBottom: 8 }}>
              You have unsaved changes. Tap Save to keep them.
            </Text>
          )}
          <Button title="Save" onPress={onSave} loading={saving} />
        </>
      )}

      <Modal visible={!!pendingLeave || !!pendingGo} transparent animationType="fade" onRequestClose={keepEditing}>
        <View style={styles.backdrop}>
          <View style={[styles.dialog, { backgroundColor: t.surface }]}>
            <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>Discard changes?</Text>
            <Text style={{ color: t.textSecondary, marginVertical: 12, lineHeight: 21 }}>
              You have unsaved changes. If you leave now, they will be lost.
            </Text>
            <Button title="Keep Editing" onPress={keepEditing} />
            <Button title="Discard Changes" variant="outline" onPress={discardAndLeave} />
          </View>
        </View>
      </Modal>
      {dialog}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: 140, height: 140, borderRadius: 70 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  dialog: { borderRadius: 16, padding: 20, width: '100%', maxWidth: 420, alignSelf: 'center' },
  section: { fontWeight: '700', marginTop: 12, marginBottom: 8 },
});
