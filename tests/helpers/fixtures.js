'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const { signToken } = require('../../src/middleware/auth');

const USER_ID = 1;
const OTHER_USER_ID = 2;
const CONN = 'fake-conn';
const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const ITINERARY_ID = '33333333-3333-4333-8333-333333333333';
const ACTIVITY_ID = '44444444-4444-4444-8444-444444444444';
const TIME = '2026-01-02 08:00:00.000';

function apiClient(user = { id: USER_ID, email: 'test@example.com' }) {
  const app = createApp();
  const token = signToken(user);
  const send = (method) => (path) =>
    request(app)[method](`/api${path}`).set('Authorization', `Bearer ${token}`);
  return {
    get: send('get'),
    post: send('post'),
    put: send('put'),
    patch: send('patch'),
    delete: send('delete'),
    anonymous: request(app),
  };
}

const tripRow = (overrides = {}) => ({
  id: TRIP_ID,
  user_id: USER_ID,
  title: 'Hill country',
  description: null,
  start_location: 'Colombo',
  start_date: '2026-01-01',
  end_date: '2026-01-10',
  travellers: 2,
  budget: '10000.00',
  currency: 'LKR',
  total_spent: '2500.50',
  version: 3,
  created_at: TIME,
  updated_at: TIME,
  deleted_at: null,
  ...overrides,
});

const itineraryRow = (overrides = {}) => ({
  id: ITINERARY_ID,
  trip_id: TRIP_ID,
  user_id: USER_ID,
  title: 'My plan',
  summary: null,
  source: 'manual',
  ai_model: null,
  disclaimer: null,
  generation_params: null,
  version: 3,
  created_at: TIME,
  updated_at: TIME,
  deleted_at: null,
  trip_deleted_at: null,
  ...overrides,
});

const activityRow = (overrides = {}) => ({
  id: ACTIVITY_ID,
  itinerary_id: ITINERARY_ID,
  user_id: USER_ID,
  day_number: 1,
  position: 0,
  title: 'Temple',
  description: null,
  start_time: '09:00:00',
  end_time: '11:00:00',
  location_name: 'Kandy',
  destination_id: null,
  estimated_cost: '500.00',
  activity_type: 'sightseeing',
  is_completed: 0,
  version: 3,
  created_at: TIME,
  updated_at: TIME,
  deleted_at: null,
  itinerary_deleted_at: null,
  ...overrides,
});

const destinationRow = (overrides = {}) => ({
  id: 1,
  name: 'Kandy',
  slug: 'kandy',
  province: 'Central',
  district: 'Kandy',
  short_description: 'Hill capital',
  description: 'Long text',
  highlights: '["Temple of the Tooth"]',
  best_time_to_visit: 'Jan-Apr',
  recommended_duration_days: 2,
  avg_daily_cost_lkr: '10000.00',
  latitude: '7.29',
  longitude: '80.63',
  image_url: null,
  image_attribution: null,
  rating: '4.5',
  is_featured: 1,
  popularity_score: 90,
  travel_tips: null,
  updated_at: TIME,
  category_id: 1,
  category_name: 'Culture',
  category_slug: 'cultural-heritage',
  category_icon: 'temple',
  ...overrides,
});

module.exports = {
  USER_ID,
  OTHER_USER_ID,
  CONN,
  TRIP_ID,
  ITINERARY_ID,
  ACTIVITY_ID,
  apiClient,
  tripRow,
  itineraryRow,
  activityRow,
  destinationRow,
};
