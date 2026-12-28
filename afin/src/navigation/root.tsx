import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CategoriesScreen } from '@/screens/categories-screen';
import { CategoryFormScreen } from '@/screens/category-form-screen';
import { ChangesScreen } from '@/screens/changes-screen';
import { EntryScreen } from '@/screens/entry-screen';
import { HistoryScreen } from '@/screens/history-screen';
import { OverviewScreen } from '@/screens/overview-screen';
import { ProfileScreen } from '@/screens/profile-screen';
import { TransferScreen } from '@/screens/transfer-screen';
import { WalletFormScreen } from '@/screens/wallet-form-screen';
import { WalletsScreen } from '@/screens/wallets-screen';
import { BankTotalScreen } from '@/screens/bank-total-screen';
import { DebtScreen } from '@/screens/debt-screen';
import { DebtsScreen } from '@/screens/debts-screen';
import { LoanFormScreen } from '@/screens/loan-form-screen';
import { LoanPaymentScreen } from '@/screens/loan-payment-screen';
import { LoanScheduleScreen } from '@/screens/loan-schedule-screen';
import { LoanScreen } from '@/screens/loan-screen';
import { MonthReviewScreen } from '@/screens/month-review-screen';
import { RepayScreen } from '@/screens/repay-screen';
import { ReportScreen } from '@/screens/report-screen';
import { TabBar } from './tab-bar';
import type { RootStackParams, TabParams } from './types';

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator<TabParams>();

function Tabs() {
  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Overview" component={OverviewScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Report" component={ReportScreen} />
      <Tab.Screen name="Debts" component={DebtsScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <NavigationContainer documentTitle={{ enabled: false }}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Wallets" component={WalletsScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="Changes" component={ChangesScreen} />
        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="Debt" component={DebtScreen} />
        <Stack.Screen name="Loan" component={LoanScreen} />
        <Stack.Screen name="LoanSchedule" component={LoanScheduleScreen} />
        <Stack.Screen name="MonthReview" component={MonthReviewScreen} />
        <Stack.Screen name="Entry" component={EntryScreen} />
        <Stack.Screen name="Transfer" component={TransferScreen} />
        <Stack.Screen name="WalletForm" component={WalletFormScreen} />
        <Stack.Screen name="CategoryForm" component={CategoryFormScreen} />
        <Stack.Screen name="Repay" component={RepayScreen} />
        <Stack.Screen name="LoanForm" component={LoanFormScreen} />
        <Stack.Screen name="LoanPayment" component={LoanPaymentScreen} />
        <Stack.Screen name="BankTotal" component={BankTotalScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
