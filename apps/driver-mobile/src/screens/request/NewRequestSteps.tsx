import { Feather } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { fontFamily, fontSize, radius, spacing } from '@ridefix/ui-tokens';
import { OutlineButton, PrimaryButton } from '../../components/PrimaryButton';
import { PrototypeMap } from '../../components/PrototypeMap';
import { LiveMap } from '../../components/live-map/LiveMap';
import { ErrorText, FlowScreen, Muted } from '../../components/Screen';
import {
  BellButton,
  FilterChip,
  IconTile,
  Logo,
  SelectMark,
  TextField,
  VehicleForm,
  VehicleIcon,
} from '../../components/parts';
import { findPlace, placeNameAt } from '../../lib/place-name';
import { DEMO_PLACE, useDriverData, type Place, type Vehicle } from '../../lib/driver-data';
import { ui } from '../../theme';

export const SERVICES = [
  {
    name: 'Roadside Assistance',
    blurb: 'Get on-site help for vehicle issues',
    icon: 'tool',
  },
  { name: 'Book a Garage', blurb: 'Find and book nearest garages', icon: 'home' },
  { name: 'Towing Service', blurb: 'Tow your vehicle to nearest garage', icon: 'truck' },
  { name: 'Battery Service', blurb: 'Battery jump start or replacement', icon: 'battery-charging' },
] as const;

export type ServiceName = (typeof SERVICES)[number]['name'];

export const PROBLEMS = [
  'Engine Problem',
  'Flat Tyre',
  'Battery Problem',
  'Out of Fuel',
  'Locked Out',
  'Accident',
  'Other',
] as const;

export interface RequestDraft {
  service: ServiceName;
  vehicle: Vehicle | null;
  problem: string;
  notes: string;
  place: Place;
  /** Photos picked on this phone, uploaded after the request is created. */
  photos: DraftPhoto[];
}

export interface DraftPhoto {
  uri: string;
  mimeType: string;
}

export const MAX_PHOTOS = 3;

export function describeProblem(draft: RequestDraft) {
  const notes = draft.notes.trim();
  return notes ? `${draft.problem}: ${notes}` : draft.problem;
}

interface StepProps {
  draft: RequestDraft;
  update: (changes: Partial<RequestDraft>) => void;
  onBack: () => void;
  onNext: () => void;
}

export function ServiceStep({
  draft,
  update,
  onBack,
  onNext,
  onNotifications,
}: StepProps & { onNotifications: () => void }) {
  const { place } = useDriverData();
  return (
    <FlowScreen
      onBack={onBack}
      footer={<PrimaryButton title="Continue" trailingArrow onPress={onNext} />}
    >
      <View style={styles.brandRow}>
        <View style={styles.brandText}>
          <Logo />
          <View style={styles.placeRow}>
            <Feather name="map-pin" size={14} color={ui.orange} />
            <Muted>{place.address}</Muted>
          </View>
        </View>
        <BellButton onPress={onNotifications} />
      </View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          What do you need help with?
        </Text>
        <Muted>Choose a service to continue</Muted>
      </View>
      <View style={styles.grid}>
        {SERVICES.map((service) => {
          const selected = draft.service === service.name;
          return (
            <Pressable
              key={service.name}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => update({ service: service.name })}
              style={[styles.serviceCard, selected && styles.selectedCard]}
            >
              <View style={styles.serviceTop}>
                <IconTile name={service.icon} size={50} />
                {selected && <SelectMark selected />}
              </View>
              <Text style={styles.cardTitle}>{service.name}</Text>
              <Muted>{service.blurb}</Muted>
            </Pressable>
          );
        })}
      </View>
    </FlowScreen>
  );
}

export function VehicleStep({ draft, update, onBack, onNext }: StepProps) {
  const { vehicles } = useDriverData();
  const [adding, setAdding] = useState(vehicles.length === 0);
  return (
    <FlowScreen
      title="Select Vehicle"
      subtitle="Choose the vehicle that needs assistance"
      onBack={onBack}
      footer={
        <PrimaryButton title="Continue" trailingArrow disabled={!draft.vehicle} onPress={onNext} />
      }
    >
      {vehicles.map((vehicle) => {
        const selected = draft.vehicle?.id === vehicle.id;
        return (
          <Pressable
            key={vehicle.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => update({ vehicle })}
            style={[styles.vehicleRow, selected && styles.selectedCard]}
          >
            <VehicleIcon kind={vehicle.kind} />
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{vehicle.name}</Text>
              <Muted>{vehicle.plate}</Muted>
            </View>
            <SelectMark selected={selected} />
          </Pressable>
        );
      })}
      {adding ? (
        <VehicleForm
          onSaved={(vehicle) => {
            update({ vehicle });
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <OutlineButton title="Add Vehicle" icon="plus" onPress={() => setAdding(true)} />
      )}
    </FlowScreen>
  );
}

export function ProblemStep({ draft, update, onBack, onNext }: StepProps) {
  return (
    <FlowScreen
      title="What Happened?"
      subtitle="Choose the problem and add any details"
      onBack={onBack}
      footer={
        <PrimaryButton title="Continue" trailingArrow disabled={!draft.problem} onPress={onNext} />
      }
    >
      <View style={styles.chips}>
        {PROBLEMS.map((problem) => (
          <FilterChip
            key={problem}
            label={problem}
            selected={draft.problem === problem}
            onPress={() => update({ problem })}
          />
        ))}
      </View>
      <TextField
        label="Notes"
        multiline
        placeholder="e.g. Car not starting, unusual noise"
        value={draft.notes}
        onChangeText={(notes) => update({ notes })}
      />
      <PhotoPicker photos={draft.photos} onChange={(photos) => update({ photos })} />
    </FlowScreen>
  );
}

export function LocationStep({ draft, update, onBack, onNext }: StepProps) {
  const { setPlace } = useDriverData();
  const [locating, setLocating] = useState(false);
  const [checking, setChecking] = useState(false);
  // The address the saved coordinates belong to. Typing a new address clears the match.
  const [resolvedAddress, setResolvedAddress] = useState(
    draft.place.address === DEMO_PLACE.address ? '' : draft.place.address,
  );
  const [error, setError] = useState('');

  function applyPlace(place: Place) {
    update({ place });
    setPlace(place);
    setResolvedAddress(place.address);
  }

  const useCurrentLocation = useCallback(async () => {
    setLocating(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError('Location permission was not given. Type your location instead.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = position.coords;
      const address = await placeNameAt(latitude, longitude);
      applyPlace({ address: address || 'Your current location', latitude, longitude });
    } catch {
      setError('Could not get your location. Type your location instead.');
    } finally {
      setLocating(false);
    }
    // applyPlace only uses setters, so it is safe to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start from where the driver is, not the sample place.
  useEffect(() => {
    if (draft.place.address === DEMO_PLACE.address) void useCurrentLocation();
    // Only when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function goNext() {
    const address = draft.place.address === DEMO_PLACE.address ? '' : draft.place.address.trim();
    if (!address) {
      setError('Enter your location.');
      return;
    }
    if (address === resolvedAddress) {
      onNext();
      return;
    }
    // A typed address: find it on the map so providers nearby can be matched.
    setChecking(true);
    setError('');
    try {
      const found = await findPlace(address);
      if (!found) {
        setError('Could not find that place. Add a town name, or use your current location.');
        return;
      }
      applyPlace({ address, latitude: found.latitude, longitude: found.longitude });
      onNext();
    } catch {
      setError('Could not find that place. Add a town name, or use your current location.');
    } finally {
      setChecking(false);
    }
  }

  const located = !!resolvedAddress && draft.place.address.trim() === resolvedAddress;

  return (
    <FlowScreen
      title="Your Location"
      subtitle="Use your current location or type where you are"
      onBack={onBack}
      footer={
        <PrimaryButton
          title={checking ? 'Finding place...' : 'Continue'}
          trailingArrow
          disabled={checking || locating}
          onPress={() => void goNext()}
        />
      }
    >
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Feather name="map-pin" size={18} color={ui.muted} />
          <TextInput
            accessibilityLabel="Location address"
            onChangeText={(address) => update({ place: { ...draft.place, address } })}
            placeholder="Address or nearby landmark"
            placeholderTextColor={ui.muted}
            style={styles.searchInput}
            value={draft.place.address === DEMO_PLACE.address ? '' : draft.place.address}
          />
        </View>
        <Pressable
          accessibilityLabel="Use my current location"
          accessibilityRole="button"
          disabled={locating}
          onPress={() => void useCurrentLocation()}
          style={styles.locate}
        >
          <Feather name={locating ? 'loader' : 'crosshair'} size={20} color={ui.orange} />
        </Pressable>
      </View>
      {located ? (
        <LiveMap
          driver={{ lat: draft.place.latitude, lng: draft.place.longitude }}
          provider={null}
          height={280}
        />
      ) : (
        <PrototypeMap
          height={280}
          label={locating ? 'Finding your location' : 'Set your location'}
        />
      )}
      <View style={styles.placeCard}>
        <IconTile name="map-pin" size={44} />
        <View style={styles.flex}>
          <Text style={styles.cardTitleSmall}>
            {locating ? 'Finding your location...' : located ? 'Your location' : 'Location'}
          </Text>
          <Muted>
            {locating
              ? 'Please wait'
              : draft.place.address && draft.place.address !== DEMO_PLACE.address
                ? draft.place.address
                : 'Not set'}
          </Muted>
        </View>
      </View>
      {!!error && <ErrorText>{error}</ErrorText>}
    </FlowScreen>
  );
}

/** Up to MAX_PHOTOS photos of the problem, from the camera or the photo library. */
function PhotoPicker({
  photos,
  onChange,
}: {
  photos: DraftPhoto[];
  onChange: (photos: DraftPhoto[]) => void;
}) {
  const [error, setError] = useState('');

  async function add(source: 'camera' | 'library') {
    setError('');
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(
        `Allow ${source === 'camera' ? 'camera' : 'photo'} access in Settings to add photos.`,
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.5,
      allowsMultipleSelection: source === 'library',
      selectionLimit: MAX_PHOTOS - photos.length,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const picked = result.assets.map((asset) => ({
      uri: asset.uri,
      mimeType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
    }));
    onChange([...photos, ...picked].slice(0, MAX_PHOTOS));
  }

  return (
    <View style={styles.photoBlock}>
      <Text style={styles.cardTitleSmall}>Photos (optional)</Text>
      <Muted>Show the provider the problem. Up to {MAX_PHOTOS} photos.</Muted>
      <View style={styles.photoRow}>
        {photos.map((photo, index) => (
          <View key={photo.uri} style={styles.photoThumbWrap}>
            <Image source={{ uri: photo.uri }} style={styles.photoThumb} />
            <Pressable
              accessibilityLabel="Remove photo"
              accessibilityRole="button"
              onPress={() => onChange(photos.filter((_, i) => i !== index))}
              style={styles.photoRemove}
            >
              <Feather name="x" size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <>
            <Pressable
              accessibilityLabel="Take a photo"
              accessibilityRole="button"
              onPress={() => void add('camera')}
              style={styles.photoAdd}
            >
              <Feather name="camera" size={22} color={ui.orange} />
            </Pressable>
            <Pressable
              accessibilityLabel="Choose photos"
              accessibilityRole="button"
              onPress={() => void add('library')}
              style={styles.photoAdd}
            >
              <Feather name="image" size={22} color={ui.orange} />
            </Pressable>
          </>
        )}
      </View>
      {!!error && <ErrorText>{error}</ErrorText>}
    </View>
  );
}

function EditButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.edit}
    >
      <Text style={styles.editText}>Edit</Text>
    </Pressable>
  );
}

function ReviewRow({
  icon,
  label,
  title,
  detail,
  onEdit,
  last,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  title: string;
  detail?: string;
  onEdit: () => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.reviewRow, !last && styles.reviewLine]}>
      <IconTile name={icon} size={44} />
      <View style={styles.flex}>
        <Text style={styles.reviewLabel}>{label}</Text>
        <Text style={styles.cardTitleSmall}>{title}</Text>
        {!!detail && <Muted>{detail}</Muted>}
      </View>
      <EditButton label={`Edit ${label}`} onPress={onEdit} />
    </View>
  );
}

export function ReviewStep({
  draft,
  sending,
  error,
  onBack,
  onEdit,
  onSend,
}: {
  draft: RequestDraft;
  sending: boolean;
  error: string;
  onBack: () => void;
  onEdit: (step: 'service' | 'vehicle' | 'problem' | 'location') => void;
  onSend: () => void;
}) {
  return (
    <FlowScreen
      title="Review Request"
      subtitle="Please check the details before sending"
      onBack={onBack}
      footer={
        <PrimaryButton
          title={sending ? 'Sending…' : 'Send Request'}
          trailingArrow={!sending}
          disabled={sending}
          onPress={onSend}
        />
      }
    >
      <View style={styles.reviewCard}>
        <ReviewRow
          icon="tool"
          label="Service Type"
          title={draft.service}
          onEdit={() => onEdit('service')}
        />
        <ReviewRow
          icon="truck"
          label="Vehicle"
          title={draft.vehicle?.name ?? 'No vehicle selected'}
          detail={draft.vehicle?.plate}
          onEdit={() => onEdit('vehicle')}
        />
        <ReviewRow
          icon="alert-triangle"
          label="Problem"
          title={draft.problem}
          detail={draft.notes.trim() || undefined}
          onEdit={() => onEdit('problem')}
        />
        <ReviewRow
          icon="map-pin"
          label="Location"
          title={draft.place.address}
          onEdit={() => onEdit('location')}
          last
        />
      </View>
      <View style={styles.shield}>
        <Feather name="shield" size={18} color={ui.orange} />
        <View style={styles.flex}>
          <Muted>
            Providers will send you offers. You choose the best one.
            {draft.photos.length > 0
              ? ` ${draft.photos.length} photo${draft.photos.length === 1 ? '' : 's'} will be sent with your request.`
              : ''}
          </Muted>
        </View>
      </View>
      {!!error && <ErrorText>{error}</ErrorText>}
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  photoBlock: { gap: spacing.sm, marginTop: spacing.md },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photoThumbWrap: { width: 84, height: 84 },
  photoThumb: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: ui.line },
  photoRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAdd: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ui.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1, gap: 2 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brandText: { gap: spacing.xs, flex: 1 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { gap: spacing.xs },
  title: { color: ui.ink, fontSize: 25, fontFamily: fontFamily.bold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  serviceCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: radius.lg + 2,
    padding: spacing.lg,
    gap: spacing.sm,
    minHeight: 170,
  },
  serviceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  selectedCard: { borderColor: ui.orange, borderWidth: 1.5, backgroundColor: ui.tint },
  cardTitle: { color: ui.ink, fontSize: fontSize.subtitle - 1, fontFamily: fontFamily.medium },
  cardTitleSmall: { color: ui.ink, fontSize: fontSize.body, fontFamily: fontFamily.medium },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: radius.lg + 2,
    padding: spacing.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  searchRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: ui.soft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.md,
    color: ui.ink,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
  },
  locate: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: ui.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: ui.line,
  },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: radius.lg + 2,
    padding: spacing.md,
  },
  edit: {
    backgroundColor: ui.soft,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editText: { color: ui.ink, fontFamily: fontFamily.regular, fontSize: fontSize.caption + 1 },
  reviewCard: {
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: radius.lg + 2,
    paddingHorizontal: spacing.md,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  reviewLine: { borderBottomWidth: 1, borderBottomColor: ui.line },
  reviewLabel: { color: ui.muted, fontFamily: fontFamily.regular, fontSize: fontSize.caption },
  shield: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: ui.tint,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
