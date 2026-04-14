import { useRef, useState } from 'react';
import { AutoComplete, Col, Form, Input, Row, Select, Spin, message } from 'antd';
import { searchPlaces, getPlaceDetails } from '../../api/places';
import { MALAYSIAN_STATES, normalizeMalaysianState } from '../../constants/malaysianStates';
import { getErrorMessage } from '../../utils/apiHelpers';

/**
 * Shared address picker used across Customers, Sales Orders,
 * Repair Orders forms in the branch portal.
 *
 * Owns 6 AntD Form fields addressed via `fieldNames`:
 *   - address           (string, street line)
 *   - postcode          (string, 5-digit)
 *   - city              (string)
 *   - state             (malaysian_state enum)
 *   - gps_lat           (number, optional)
 *   - gps_lng           (number, optional)
 *
 * Props:
 *   form        — AntD form instance (required)
 *   fieldNames  — override field names, e.g. { address: 'delivery_address', postcode: 'delivery_postcode', ... }
 *   required    — if true, address/postcode/city/state are all required
 *   showGps     — render hidden GPS fields (default true)
 *   disabled    — disable all inputs
 */
export default function AddressPicker({
  form,
  fieldNames = {},
  required = false,
  showGps = true,
  disabled = false,
  label = 'Address',
}) {
  const names = {
    address: 'address',
    postcode: 'postcode',
    city: 'city',
    state: 'state',
    gps_lat: 'gps_lat',
    gps_lng: 'gps_lng',
    ...fieldNames,
  };

  const [options, setOptions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const timerRef = useRef(null);

  const handleSearch = (value) => {
    setSearchText(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!value || value.length < 2) {
      setOptions([]);
      return;
    }
    setSearching(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await searchPlaces(value);
        const suggestions = res.data || [];
        setOptions(suggestions.map(s => ({
          value: s.description,
          label: s.description,
          placeId: s.place_id,
        })));
      } catch {
        setOptions([]);
      } finally {
        setSearching(false);
      }
    }, 400);
  };

  const handleSelect = async (_value, option) => {
    const placeId = option?.placeId;
    if (!placeId) return;
    setSearchText('');
    setOptions([]);
    try {
      const res = await getPlaceDetails(placeId);
      const place = res.data || {};
      const patch = {
        [names.address]: place.address || null,
        [names.postcode]: place.postcode || null,
        [names.city]: place.city || null,
        [names.state]: normalizeMalaysianState(place.state) || null,
      };
      if (showGps) {
        patch[names.gps_lat] = place.latitude ?? null;
        patch[names.gps_lng] = place.longitude ?? null;
      }
      form.setFieldsValue(patch);

      const missing = [];
      if (!patch[names.postcode]) missing.push('postcode');
      if (!patch[names.city]) missing.push('city');
      if (!patch[names.state]) missing.push('state');
      if (missing.length > 0) {
        message.warning(`Address filled, but please confirm: ${missing.join(', ')}`);
      } else {
        message.success('Address auto-filled from Google Maps');
      }
    } catch (error) {
      message.error(getErrorMessage(error, 'Failed to get place details'));
    }
  };

  const requiredRule = (fieldLabel) =>
    required ? [{ required: true, message: `${fieldLabel} is required` }] : [];

  return (
    <>
      <Form.Item label={`Search ${label.toLowerCase()}`} tooltip="Type a place name — fields below will auto-fill">
        <AutoComplete
          value={searchText}
          options={options}
          onSearch={handleSearch}
          onSelect={handleSelect}
          onChange={(v) => setSearchText(v)}
          notFoundContent={searching ? <Spin size="small" /> : null}
          placeholder="Start typing..."
          disabled={disabled}
          allowClear
        />
      </Form.Item>

      <Form.Item
        label={label}
        name={names.address}
        rules={[
          ...requiredRule(label),
          { max: 500, message: 'Address must not exceed 500 characters' },
        ]}
      >
        <Input.TextArea rows={2} disabled={disabled} placeholder="Street / unit / building" />
      </Form.Item>

      <Row gutter={12}>
        <Col span={8}>
          <Form.Item
            label="Postcode"
            name={names.postcode}
            rules={[
              ...requiredRule('Postcode'),
              { pattern: /^\d{5}$/, message: 'Must be 5 digits' },
            ]}
          >
            <Input disabled={disabled} placeholder="50000" maxLength={5} />
          </Form.Item>
        </Col>
        <Col span={16}>
          <Form.Item
            label="City"
            name={names.city}
            rules={[
              ...requiredRule('City'),
              { max: 100, message: 'Max 100 characters' },
            ]}
          >
            <Input disabled={disabled} placeholder="Kuala Lumpur" />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item
        label="State"
        name={names.state}
        rules={requiredRule('State')}
      >
        <Select
          disabled={disabled}
          placeholder="Select state"
          showSearch
          options={MALAYSIAN_STATES.map(s => ({ value: s, label: s }))}
        />
      </Form.Item>

      {showGps && (
        <>
          <Form.Item name={names.gps_lat} hidden><Input /></Form.Item>
          <Form.Item name={names.gps_lng} hidden><Input /></Form.Item>
        </>
      )}
    </>
  );
}
