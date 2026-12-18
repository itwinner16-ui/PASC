/**
 * Admin: Device Management Screen
 * Register, view and edit electrical devices.
 */
import { useState, useEffect } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { createElectricalDevice, fetchAdminDevices, updateElectricalDevice } from '@/services/supabase/device-access';

const DEVICE_TYPES = ['light', 'socket', 'multiplug', 'motor', 'hvac', 'general', 'other'];
const STATUSES     = ['active', 'inactive', 'maintenance', 'fault'];

const EMPTY_FORM = { name: '', deviceType: 'general', location: '', hardwareId: '', description: '', isPublic: true, status: 'active' };

export default function DeviceManagementScreen() {
  const { profile } = useSmartPacsAuth();
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [devices,   setDevices]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [error,     setError]     = useState('');
  const [showForm,  setShowForm]  = useState(false);
  const [editing,   setEditing]   = useState(null); // device id or null
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [saving,    setSaving]    = useState(false);
  const [formError, setFormError] = useState('');

  if (profile && profile.role !== 'ADMIN') {
    return <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}><Text style={s.error}>Administrator access required.</Text></SafeAreaView>;
  }

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try { setDevices(await fetchAdminDevices()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { void load(); }, []);

  function openCreate() {
    setForm(EMPTY_FORM);
    setEditing(null);
    setFormError('');
    setShowForm(true);
  }

  function openEdit(device) {
    setForm({
      name:        device.name,
      deviceType:  device.device_type,
      location:    device.location ?? '',
      hardwareId:  device.hardware_id ?? '',
      description: device.description ?? '',
      isPublic:    device.is_public,
      status:      device.status,
    });
    setEditing(device.id);
    setFormError('');
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Device name is required.'); return; }
    if (!form.location.trim()) { setFormError('Location is required.'); return; }
    setSaving(true); setFormError('');
    try {
      if (editing) {
        await updateElectricalDevice(editing, form);
      } else {
        await createElectricalDevice(form);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const STATUS_COLORS = { active: 'green', inactive: 'muted', maintenance: 'orange', fault: 'red' };

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>

      {showForm ? (
        <ScrollView contentContainerStyle={s.formScroll} keyboardShouldPersistTaps="handled">
          <Text style={s.formTitle}>{editing ? 'Edit Device' : 'Register New Device'}</Text>

          <Field label="Device Name *"  value={form.name}        onChange={(v) => setForm({ ...form, name: v })}        placeholder="e.g. Main Office Light"     palette={palette} />
          <Field label="Location *"     value={form.location}    onChange={(v) => setForm({ ...form, location: v })}    placeholder="e.g. Office Room A"         palette={palette} />
          <Field label="Hardware ID"    value={form.hardwareId}  onChange={(v) => setForm({ ...form, hardwareId: v })}  placeholder="e.g. ESP32-LIGHT-001"       palette={palette} />
          <Field label="Description"    value={form.description} onChange={(v) => setForm({ ...form, description: v })} placeholder="Optional description"        palette={palette} />

          {/* Device Type */}
          <Text style={s.fieldLabel}>Device Type</Text>
          <View style={s.chipRow}>
            {DEVICE_TYPES.map((t) => (
              <Pressable key={t} style={[s.chip, form.deviceType === t && s.chipSelected]} onPress={() => setForm({ ...form, deviceType: t })}>
                <Text style={[s.chipText, form.deviceType === t && s.chipTextSelected]}>{t}</Text>
              </Pressable>
            ))}
          </View>

          {/* Status (edit only) */}
          {editing ? (
            <>
              <Text style={s.fieldLabel}>Status</Text>
              <View style={s.chipRow}>
                {STATUSES.map((st) => (
                  <Pressable key={st} style={[s.chip, form.status === st && s.chipSelected]} onPress={() => setForm({ ...form, status: st })}>
                    <Text style={[s.chipText, form.status === st && s.chipTextSelected]}>{st}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {/* Public toggle */}
          <Pressable style={s.toggle} onPress={() => setForm({ ...form, isPublic: !form.isPublic })}>
            <View style={[s.toggleBox, form.isPublic && s.toggleBoxOn]}>
              <View style={[s.toggleThumb, form.isPublic && s.toggleThumbOn]} />
            </View>
            <Text style={s.toggleLabel}>
              {form.isPublic ? 'Visible to all users (public)' : 'Restricted — not visible to users'}
            </Text>
          </Pressable>

          {formError ? <Text style={s.error}>{formError}</Text> : null}

          <Pressable style={[s.btn, s.btnPrimary, saving && s.btnDisabled]} disabled={saving} onPress={handleSave}>
            <Text style={s.btnPrimaryText}>{saving ? 'Saving…' : editing ? 'Save Changes' : 'Register Device'}</Text>
          </Pressable>
          <Pressable style={s.cancelBtn} onPress={() => setShowForm(false)}>
            <Text style={s.cancelText}>Cancel</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <>
          <View style={s.header}>
            <View>
              <Text style={s.title}>Device Management</Text>
              <Text style={s.subtitle}>{devices.length} device{devices.length !== 1 ? 's' : ''} registered</Text>
            </View>
            <Pressable style={s.addBtn} onPress={openCreate}>
              <Text style={s.addBtnText}>+ Add</Text>
            </Pressable>
          </View>

          {error ? <Text style={s.error}>{error}</Text> : null}
          {loading && !refreshing ? <Text style={s.loading}>Loading…</Text> : null}

          <FlatList
            data={devices}
            keyExtractor={(d) => d.id}
            contentContainerStyle={s.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
            renderItem={({ item }) => {
              const col = STATUS_COLORS[item.status] ?? 'muted';
              return (
                <Pressable style={s.card} onPress={() => openEdit(item)}>
                  <View style={s.cardTop}>
                    <Text style={s.deviceName}>{item.name}</Text>
                    <View style={[s.statusBadge, { backgroundColor: palette[col + 'Soft'] }]}>
                      <Text style={[s.statusText, { color: palette[col] }]}>{item.status.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={s.deviceMeta}>{item.device_type?.toUpperCase()} · {item.location}</Text>
                  {item.hardware_id ? <Text style={s.hwId}>HW: {item.hardware_id}</Text> : null}
                  <Text style={s.editHint}>Tap to edit →</Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={!loading ? <Text style={s.empty}>No devices registered. Tap + Add to create one.</Text> : null}
          />
        </>
      )}
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, placeholder, palette }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: palette.heading, fontSize: 13, fontWeight: '700', marginBottom: 6 }}>{label}</Text>
      <TextInput
        style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 12, color: palette.text, fontSize: 14 }}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
      />
    </View>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:            { flex: 1, backgroundColor: p.page },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title:           { color: p.heading, fontSize: 22, fontWeight: '800' },
  subtitle:        { color: p.muted, fontSize: 12, marginTop: 2 },
  addBtn:          { backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  addBtnText:      { color: p.white, fontSize: 13, fontWeight: '700' },
  error:           { color: p.red, margin: 20, fontSize: 13 },
  loading:         { color: p.muted, textAlign: 'center', margin: 24 },
  list:            { paddingHorizontal: 20, paddingBottom: 32 },
  card:            { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 14, marginBottom: 10 },
  cardTop:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  deviceName:      { color: p.heading, fontSize: 15, fontWeight: '700', flex: 1 },
  statusBadge:     { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  statusText:      { fontSize: 10, fontWeight: '800' },
  deviceMeta:      { color: p.muted, fontSize: 11, marginBottom: 2 },
  hwId:            { color: p.muted, fontSize: 10, fontFamily: 'monospace' },
  editHint:        { color: p.accent, fontSize: 11, marginTop: 6 },
  empty:           { color: p.muted, textAlign: 'center', marginTop: 48, fontSize: 14, paddingHorizontal: 32 },
  formScroll:      { padding: 20, paddingBottom: 48 },
  formTitle:       { color: p.heading, fontSize: 22, fontWeight: '800', marginBottom: 20 },
  fieldLabel:      { color: p.heading, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  chipRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip:            { borderWidth: 1, borderColor: p.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: p.surface },
  chipSelected:    { borderColor: p.accent, backgroundColor: p.blueSoft },
  chipText:        { color: p.muted, fontSize: 12, fontWeight: '600' },
  chipTextSelected:{ color: p.accent, fontWeight: '800' },
  toggle:          { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  toggleBox:       { width: 48, height: 28, borderRadius: 14, backgroundColor: p.border, padding: 3, justifyContent: 'center' },
  toggleBoxOn:     { backgroundColor: p.green },
  toggleThumb:     { width: 22, height: 22, borderRadius: 11, backgroundColor: p.white },
  toggleThumbOn:   { alignSelf: 'flex-end' },
  toggleLabel:     { flex: 1, color: p.text, fontSize: 13 },
  btn:             { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, marginBottom: 10 },
  btnPrimary:      { backgroundColor: p.accent },
  btnPrimaryText:  { color: p.white, fontSize: 15, fontWeight: '700' },
  btnDisabled:     { opacity: 0.5 },
  cancelBtn:       { alignItems: 'center', paddingVertical: 12 },
  cancelText:      { color: p.muted, fontSize: 14 },
});
