import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import api, { getImageUrl } from '../../services/api';
import { ShoppingCart, Search, Bell, BellOff } from 'lucide-react-native';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Footer from '../../components/Footer';
import { formatPromoLabel, getEffectivePrice } from '../../utils/medicineHelpers';

const { width } = Dimensions.get('window');
const cardWidth = (width - 48 - 16) / 2;

export default function CatalogScreen() {
  const params = useLocalSearchParams<{ categoryId?: string; filter?: string }>();
  const [medicines, setMedicines] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(params.categoryId || 'ALL');
  const [activeFilter, setActiveFilter] = useState<string>(params.filter || 'all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { fetchCartCount } = useCart();
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (params.categoryId) setSelectedCategory(String(params.categoryId));
    if (params.filter) setActiveFilter(String(params.filter));
  }, [params.categoryId, params.filter]);

  useEffect(() => {
    fetchCatalogData();
  }, []);

  const fetchCatalogData = async () => {
    try {
      const [medRes, catRes] = await Promise.all([
        api.get('medicines/'),
        api.get('medicines/categories/'),
      ]);
      setMedicines(medRes.data.results || medRes.data);
      setCategories(catRes.data.results || catRes.data);
    } catch (error) {
      console.error("Failed to fetch catalog", error);
      Alert.alert("Erreur", "Impossible de charger le catalogue de médicaments.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchCatalogData();
  };

  const addToCart = async (med: any) => {
    if (!isAuthenticated) {
      Alert.alert("Connexion requise", "Veuillez vous connecter pour ajouter au panier.", [
        { text: "Annuler", style: "cancel" },
        { text: "Se connecter", onPress: () => router.push('/(auth)/login' as any) },
      ]);
      return;
    }
    try {
      await api.post('orders/cart/', { medicine_id: med.id, quantity: 1 });
      await fetchCartCount();
      Alert.alert("Succès", `${med.name} ajouté au panier !`);
    } catch (error: any) {
      console.error("Failed adding to cart", error);
      const msg = error.response?.data?.error || "Échec de l'ajout au panier.";
      Alert.alert("Erreur", msg);
    }
  };

  const toggleNotifyMe = async (med: any) => {
    if (!isAuthenticated) {
      Alert.alert("Connexion requise", "Connectez-vous pour activer l'alerte de disponibilité.", [
        { text: "Annuler", style: "cancel" },
        { text: "Se connecter", onPress: () => router.push('/(auth)/login' as any) },
      ]);
      return;
    }
    try {
      const res = await api.post(`medicines/${med.id}/notify_me/`);
      const subscribed = res.data?.subscribed;
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? { ...m, is_subscribed_alert: subscribed } : m))
      );
      Alert.alert(
        subscribed ? "Alerte activée" : "Alerte désactivée",
        res.data?.message || (subscribed ? "Vous serez prévenu dès son arrivée !" : "Alerte retirée.")
      );
    } catch (error: any) {
      Alert.alert("Erreur", error.response?.data?.error || "Impossible de modifier l'alerte.");
    }
  };

  const filteredMedicines = medicines.filter((med: any) => {
    const matchesSearch =
      med.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (med.description && med.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCat =
      selectedCategory === 'ALL' || String(med.category) === String(selectedCategory);
    const matchesTab =
      activeFilter === 'all' ||
      (activeFilter === 'promo' && !med.is_upcoming && med.has_promotion) ||
      (activeFilter === 'upcoming' && med.is_upcoming);
    return matchesSearch && matchesCat && matchesTab;
  });

  const chunkData = (data: any[]) => {
    const rows = [];
    rows.push({ type: 'HEADER', id: 'HEADER' });
    rows.push({ type: 'SEARCH', id: 'SEARCH' });
    for (let i = 0; i < data.length; i += 2) {
      rows.push({
        type: 'ROW',
        id: `row-${i}`,
        items: data.slice(i, i + 2),
      });
    }
    if (data.length === 0) {
      rows.push({ type: 'EMPTY', id: 'EMPTY' });
    }
    return rows;
  };

  const renderItem = ({ item }: { item: any }) => {
    if (item.type === 'HEADER') {
      return (
        <View style={styles.header}>
          <Text style={styles.title}>Catalogue médical</Text>
          <Text style={styles.subtitle}>Trouvez facilement vos médicaments</Text>
        </View>
      );
    }

    if (item.type === 'SEARCH') {
      return (
        <View style={styles.stickySearchWrapper}>
          <View style={styles.searchContainer}>
            <Search size={20} color="#94a3b8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher un médicament..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#94a3b8"
            />
          </View>

          <View style={styles.tabsRow}>
            {[
              { key: 'all', label: 'Tous' },
              { key: 'promo', label: 'Promos' },
              { key: 'upcoming', label: 'À venir' },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, activeFilter === t.key && styles.tabPillActive]}
                onPress={() => setActiveFilter(t.key)}
              >
                <Text style={[styles.tabText, activeFilter === t.key && { color: '#fff' }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {categories.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.catChip, selectedCategory === 'ALL' && styles.catChipActive]}
                onPress={() => setSelectedCategory('ALL')}
              >
                <Text style={[styles.catChipText, selectedCategory === 'ALL' && { color: '#fff' }]}>Toutes</Text>
              </TouchableOpacity>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.catChip, String(selectedCategory) === String(cat.id) && styles.catChipActive]}
                  onPress={() => setSelectedCategory(String(cat.id))}
                >
                  <Text style={[styles.catChipText, String(selectedCategory) === String(cat.id) && { color: '#fff' }]}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      );
    }

    if (item.type === 'EMPTY') {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Aucun médicament trouvé pour ces critères.</Text>
        </View>
      );
    }

    return (
      <View style={styles.row}>
        {item.items.map((med: any) => {
          const effective = getEffectivePrice(med);
          const isUnavailable = med.is_upcoming || med.stock <= 0;
          return (
            <View key={med.id} style={styles.card}>
              <TouchableOpacity
                style={styles.imageContainer}
                onPress={() => Alert.alert(med.name, med.description || "Aucune description disponible")}
              >
                {med.image ? (
                  <Image
                    source={{ uri: getImageUrl(med.image) }}
                    style={styles.image}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <ShoppingCart size={40} color="#cbd5e1" opacity={0.3} />
                  </View>
                )}

                {med.is_upcoming ? (
                  <View style={[styles.promoCorner, { backgroundColor: '#2563eb' }]}>
                    <Text style={styles.promoCornerText}>À venir</Text>
                  </View>
                ) : med.has_promotion && med.active_promotion ? (
                  <View style={styles.promoCorner}>
                    <Text style={styles.promoCornerText}>{formatPromoLabel(med.active_promotion)}</Text>
                  </View>
                ) : null}

                <View style={styles.priceBadge}>
                  {med.has_promotion && (
                    <Text style={styles.oldPriceText}>KMF {parseFloat(med.price).toLocaleString()}</Text>
                  )}
                  <Text style={[styles.priceText, med.has_promotion && { color: '#dc2626' }]}>
                    KMF {effective.toLocaleString()}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.cardInfo}>
                {med.category_name ? (
                  <Text style={styles.categoryTag} numberOfLines={1}>{med.category_name}</Text>
                ) : null}
                <Text style={styles.medName} numberOfLines={1}>{med.name}</Text>
                <Text style={styles.medDesc} numberOfLines={2}>
                  {med.is_upcoming && med.expected_arrival_date
                    ? `Prévu le ${med.expected_arrival_date}`
                    : (med.description || 'Aucune description disponible')}
                </Text>

                {isUnavailable ? (
                  <TouchableOpacity
                    style={[styles.addButton, { backgroundColor: med.is_subscribed_alert ? '#10b981' : '#2563eb' }]}
                    onPress={() => toggleNotifyMe(med)}
                  >
                    {med.is_subscribed_alert ? <BellOff size={15} color="#fff" /> : <Bell size={15} color="#fff" />}
                    <Text style={styles.addButtonText}>
                      {med.is_subscribed_alert ? 'Alerte ✓' : 'Me prévenir'}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={() => addToCart(med)}
                  >
                    <ShoppingCart size={16} color="#ffffff" />
                    <Text style={styles.addButtonText}>Ajouter</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
        {item.items.length === 1 && <View style={{ width: cardWidth, margin: 8 }} />}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#033487" />
          <Text style={styles.loadingText}>Récupération des médicaments...</Text>
        </View>
      ) : (
        <FlatList
          data={chunkData(filteredMedicines)}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onRefresh={handleRefresh}
          refreshing={isRefreshing}
          stickyHeaderIndices={[1]}
          ListFooterComponent={<Footer />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  header: { padding: 24, paddingBottom: 10, backgroundColor: '#fff' },
  stickySearchWrapper: {
    backgroundColor: '#fff', paddingHorizontal: 24, paddingBottom: 12, paddingTop: 5,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#033487' },
  subtitle: { fontSize: 14, color: '#64748b', marginTop: 2 },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 16,
    paddingHorizontal: 16, paddingVertical: 5, borderWidth: 1, borderColor: '#e2e8f0',
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16, color: '#0f172a' },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabPill: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: '#f1f5f9' },
  tabPillActive: { backgroundColor: '#033487' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  catChip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', marginRight: 6, backgroundColor: '#fff' },
  catChipActive: { backgroundColor: '#1e293b', borderColor: '#1e293b' },
  catChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 16 },
  listContent: { paddingBottom: 20 },
  row: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 8 },
  card: {
    width: cardWidth, backgroundColor: '#ffffff', borderRadius: 24, margin: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 3,
    borderWidth: 1, borderColor: '#f1f5f9', overflow: 'hidden',
  },
  imageContainer: { width: '100%', height: 140, backgroundColor: '#f8fafc', position: 'relative' },
  image: { width: '100%', height: '100%' },
  imagePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  promoCorner: { position: 'absolute', top: 8, left: 8, backgroundColor: '#ef4444', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  promoCornerText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  priceBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: 'rgba(255, 255, 255, 0.92)', paddingHorizontal: 10, paddingVertical: 5, borderTopLeftRadius: 16, alignItems: 'flex-end' },
  oldPriceText: { fontSize: 10, color: '#94a3b8', textDecorationLine: 'line-through' },
  priceText: { fontWeight: '800', color: '#033487', fontSize: 13 },
  cardInfo: { padding: 12 },
  categoryTag: { fontSize: 10, color: '#2563eb', fontWeight: '700', marginBottom: 2 },
  medName: { fontSize: 15, fontWeight: '700', color: '#1e293b', marginBottom: 4 },
  medDesc: { fontSize: 12, color: '#94a3b8', height: 32, marginBottom: 12 },
  addButton: {
    backgroundColor: '#033487', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 12, gap: 6,
  },
  addButtonText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  emptyContainer: { padding: 40, alignItems: 'center' },
  emptyText: { textAlign: 'center', color: '#94a3b8', fontSize: 16 },
});
