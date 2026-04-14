import apiClient from './client';

export const searchPlaces = async (input) => {
  return apiClient.get('/places/autocomplete', { params: { input } });
};

export const getPlaceDetails = async (placeId) => {
  return apiClient.get('/places/details', { params: { place_id: placeId } });
};
