import numpy as np
import pytz
import datetime
from collections import defaultdict, Counter
import requests
#print([p for p in global_players if global_players[p] == "Aznou"])
season_start_date = "2026-07-22"
date_to_check_new_additions = '2026-07-22 03:27'
new_season_model = 0
deadline_lock_theory = False
extend_two_weeks = 1
dgw_theory = True
bgw_theory = True
#dgw_factor2 = bgw_factor2 = 2.3*1.07*0.97
#bgw_factor2 = 1.25
#dgw_factor2 = bgw_factor2 = 1
#dgw_factor2 = bgw_factor2 = 2*1.25
use_weighting = 0
rise_weight = 0.4
fall_weight = 0.3
unpause_suspension = 1
per_min_flag = False
all_day_flag = False
pss = []
pss2 = []
pss2 = []
focus = 430
print_nti = 0
hist = 210
from_bootstrap = False
only_before_deadline = 0
no_low_eff = False
model_season_corr = 8.6/9.5
#model_season_corr = 1
unsure_factor = 1.2
discard_AM = False
increase_eff = False
damping = 0.85
keep_unsure = 0.3
#keep_unsure = 0
dgw_factor = 1.7
bgw_factor = 1.5
fraction_of_day_passed = 1
#dgw_factor = 1
#bgw_factor = 1
if discard_AM and 0:
    dgw_factor = 1
    bgw_factor = 1
retrain = False
use_saved_state = True

#retrain = True
#use_saved_state = False

dont_adjust_fallers = False
collect_flag_fallers = []
deadline_discard_rise = 0.29
todays = {}
deadline_discard_fall = 0.34
fac_always = 1.11
#fac_always = 1
fac_last = 1.06
last_countz = 0
if from_bootstrap:
    fac_always = 1
    fac_last = 1

WC_original = 1
#WC_original = 0.8
WC2 = 0.8
WC2 = 1
#WC2 = 0.8

slow_days = [3,4,5,6,7,8,-8,-7,-6,-5,-4,-3,-2] #only for falls
#slow_days = []
double_mul = 0.39
#double_mul = 0.39

prevent = [173,464,397,189,582]
prevent = [397,189,365,553,416,173,520,560,559,10,179,609]
prevent = [560,559,609]

prevent = [698,455,58,169,784,374]
prevent = [210]
#prevent = []
force_fall = []

fake_rise = []
#fake_rise = [89]

double_mul_fall = 0.75/0.96

dgw_factor2 = 1/double_mul
bgw_factor2 = 1/double_mul_fall

reduction = deadline_discard_fall # 1 means no reduction
#reduction = 0.5
#reduction = 0.3
#reduction = 1
w_rise =1
w_fall = 1
if use_weighting:
    reduction= 1
    double_mul_fall = 1
    double_mul = 1
    deadline_discard_rise = 1
    deadline_discard_fall = 1
    w_rise = rise_weight
    w_fall = fall_weight

curgw = np.load("/home/liveFPL/mysite/livedata/curgw.npy",allow_pickle= True)
#curgw = curgw -1
selected = np.load("/home/liveFPL/mysite/predictor/selected.npy",allow_pickle=True).item()
types = np.load("/home/liveFPL/mysite/livedata/"+str(curgw)+"_types.npy",allow_pickle=True).item()
print(curgw)
if curgw == 38 or curgw ==1:
    prices = np.load("/home/liveFPL/mysite/livedata/now_prices.npy",allow_pickle=True).item()

    dct = {i:{'total_in': 0, 'total_out': 0, 'total_in_if_counts': 0, 'total_out_if_counts': 0} for i in prices.keys()}
    todaydate = datetime.date.today().strftime('%Y-%m-%d')
    result_all = {todaydate:dct}
    result_all = { [d[0:d.find("T")] for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)][0]:dct}
    waiting_for_data = False
    curgw = 1
else:
    try:
        result_all = np.load("/home/liveFPL/mysite/predictor/Data/GW"+str(curgw)+"/result_cumulative.npy",allow_pickle=True).item()
        waiting_for_data = False
    except:
        result_all = np.load("/home/liveFPL/mysite/predictor/Data/GW"+str(curgw-1)+"/result_cumulative.npy",allow_pickle=True).item()
        waiting_for_data = True

if discard_AM:
    result_AM = np.load("/home/liveFPL/mysite/predictor/Data/GW"+str(curgw)+"/resultAM.npy",allow_pickle=True).item()
    for k,v in result_AM.items():
        if k not in result_all:
            pass
        else:
            old_data = result_all[k]
            for k2,v2 in v.items():
                if k2 in old_data:
                    old_data[k2]['total_in_if_counts'] -= v2['total_in']
                    old_data[k2]['total_out_if_counts'] -= v2['total_out']

            result_all[k] = old_data
#waiting_for_data = False

result = {k:v for k,v in result_all.items() if "GW" not in k}

extras = {k:v for k,v in result_all.items() if "GW"  in k}
print(extras.keys())
#extras['GW1_lastpush']
deadlines = [d[0:d.find("T")] for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)]

# Dictionary to store ownership data for all elements
import json
ownership_cache = {}
import os
if 0:

    base_dir = '/home/liveFPL/mysite/predictor/flags/'
    for filename in os.listdir(base_dir):
        if filename.endswith('.json'):
            element = int(filename.split('.')[0])
            with open(os.path.join(base_dir, filename), 'r') as file:
                ownership_cache[element] = json.load(file)

import os
import json
from collections import defaultdict
from tqdm import tqdm

def next_deadline_after(dt):
    """
    Return the next deadline strictly after dt (using deadlines3).
    If none exists, fall back to dt + 8 days.
    """
    try:
        dt2 = [d for d in deadlines3 if dt < d][0]
        return dt2 + timedelta(hours=0)
    except:
        return dt + timedelta(hours=8.5*24)

import ast  # For safely evaluating the text file's list format
from datetime import datetime  # To handle date comparisons
from tqdm import tqdm
def flat(l):
    return [item for sublist in l for item in sublist]
element_data = np.load("/home/liveFPL/mysite/predictor/all_flags_from_cron.npy",allow_pickle=True).item()
global_players = np.load("/home/liveFPL/mysite/livedata/"+str(curgw)+"_players.npy", allow_pickle=True).item()
global_teams = np.load("/home/liveFPL/mysite/livedata/"+str(curgw)+"_teams.npy", allow_pickle=True).item()

if 0:
    # Path to the text file with status changes
    status_changes_file = "/home/liveFPL/mysite/predictor/all_status.txt"  # Update if needed

    # Assuming element_data is already populated from the JSON files
    # Example of element_data structure (replace with actual data)
    # element_data = {
    #     "1": [{"timestamp": "2024-09-03 02:30", "status": "u", "news": "No news"}],
    #     "2": [{"timestamp": "2024-09-03 02:30", "status": "i", "news": "In the dream team"}],
    # }

    # Read and process the status changes from the text file
    with open(status_changes_file, 'r') as f:
        status_changes = ast.literal_eval(f.read())  # Safely evaluate the text content

    # Define the cutoff date for comparison
    cutoff_date = datetime.strptime("2024-09-03 02:30", "%Y-%m-%d %H:%M")

    # Process status changes from the text file (bottom up)
    for change in tqdm(reversed(status_changes)):
        # Assuming the structure is consistent as shown in your example
        if len(change) >= 6:
            element_id = int(change[1])
            date_str = change[2]
            date = datetime.strptime("{} 01:00 2024".format(date_str), "%d %b %H:%M %Y")  # Convert date string to datetime
            #print(date)
            # Only process dates before September 3rd, 2:30 AM
            if date < cutoff_date:

                # Extract the old status and news from the change
                old_status = change[5].split(" to ")[0]  # e.g., "A"
                old_news = change[4].split(" to ")[0]    # e.g., "A"
                new_status = change[5].split(" to ")[1]  # e.g., "A"
                new_news = change[4].split(" to ")[1]    # e.g., "A"
                #print(old_status,old_news)
                # If this is the first entry for this element in element_data, create an initial entry
                # Check if this is the oldest date or if the element is not in element_data
                is_oldest_date = True
                if element_id in element_data and element_data[element_id]:
                    for record in element_data[element_id]:
                        s = datetime.strptime(record['timestamp'][0:10], "%Y-%m-%d")
                        if date < s:
                            is_oldest_date = False
                            break

                #print(element_data[element_id])
                # If it's the first entry or the oldest date for this element, create an initial entry
                if element_id not in element_data or not element_data[element_id] or is_oldest_date:

                    # Create an initial entry for this element on July 20th
                    initial_timestamp = "2024-07-19 01:00"
                    element_data[element_id].insert(0, {  # Insert at the beginning
                        "timestamp": initial_timestamp,
                        "status": old_status,  # Set to the old status
                        "news": old_news       # Set to the old news extracted
                    })
                #print(element_data[element_id])
                # Append the current change to the existing element_data
                status_change = change[4]  # e.g., "100 to 75"
                news_change = change[5]     # e.g., "A to I"

                # Append the current change to the dictionary
                element_data[element_id].insert(0, {
                    "timestamp": date.strftime("%Y-%m-%d %H:%M"),  # Format date for consistency
                    "status": new_status,  # Using the current status change directly
                    "news": new_news    # Using the current news change directly
                })
                #print(element_data[element_id])
    for element_id, records in element_data.items():
        # Sort the records in place based on timestamp
        records.sort(key=lambda record: record['timestamp'])

#100 to 75, reset if positive?
#25 to 100, 2 day lock?
#0 to 50, 8 day lock?

from datetime import datetime, timedelta,timezone
deadlines = [d[0:d.find("T")] for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)]

deadlines2 = [datetime.strptime(date_str, '%Y-%m-%d') for date_str in deadlines]
deadlines3 = [datetime.fromisoformat(str(d).replace('Z', '+00:00')).astimezone(timezone.utc).replace(tzinfo=None)  for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)]
flag_letters = ['I',"S","D","N","U"]
import re
from datetime import datetime, timedelta

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12
}

def parse_suspension_until(news: str, ref_dt: datetime):
    """
    Parse FPL-ish strings like:
      "Suspended until 15 Dec"
      "Suspended until 15 Dec 2025"
      "Suspended until 15 Dec 23:59"
      "Suspended until 15 Dec 2025 23:59"
    Returns a naive datetime (local/naive) or None if not parseable.
    """
    if not news:
        return None

    s = str(news).strip()

    # common formats: day + month + optional year + optional time
    # examples matched:
    # 15 Dec
    # 15 Dec 2025
    # 15 Dec 23:59
    # 15 Dec 2025 23:59
    m = re.search(
        r"(?i)\bsuspended\s+until\s+(\d{1,2})\s+([A-Za-z]{3,5})(?:\s+(\d{4}))?(?:\s+(\d{1,2}):(\d{2}))?\b",
        s
    )
    if not m:
        return None

    day = int(m.group(1))
    mon_txt = m.group(2).lower()
    mon = _MONTHS.get(mon_txt[:4] if mon_txt.startswith("sept") else mon_txt[:3])
    if not mon:
        return None

    year = int(m.group(3)) if m.group(3) else ref_dt.year
    hh = int(m.group(4)) if m.group(4) else 23
    mm = int(m.group(5)) if m.group(5) else 59

    try:
        dt = datetime(year, mon, day, hh, mm)
    except ValueError:
        return None

    # If no explicit year was provided and the date looks "behind" ref_dt,
    # roll it forward one year (handles Dec/Jan boundary weirdness).
    if not m.group(3) and dt < (ref_dt - timedelta(days=7)):
        try:
            dt = datetime(year + 1, mon, day, hh, mm)
        except ValueError:
            pass

    return dt
def find_locked_players(element_data):
    # Dictionary to store players and their lock end time
    locked_players = {}
    flag_removed = {}
    reset_from = {}
    base_time = datetime.strptime(date_to_check_new_additions, '%Y-%m-%d %H:%M')
    # Iterate over each player (key) in the dictionary
    for element_id, history in element_data.items():

        last_status = None
        last_news = None
        last_timestamp = None

        # Iterate over the player's history
        for record in history:
            timestamp = datetime.strptime(record['timestamp'], '%Y-%m-%d %H:%M')
            status = record['status'].upper()  # Normalize to upper case for comparison
            news = record['news']

            if timestamp > base_time and record ==history[0]:

                lock_until = timestamp + timedelta(days=7)
                if deadline_lock_theory:
                    lock_until = next_deadline_after(lock_until)
                try:

                    first_gw = [d for d in deadlines3 if timestamp<d][0]
                    last_gw = [d for d in deadlines3 if lock_until<d][0]
                    if first_gw == last_gw or 1:

                        print("Changed from ",lock_until)
                        lock_until = last_gw+ timedelta(days=3)
                except:
                    pass

                if element_id in locked_players:
                    locked_players[element_id].append([timestamp,lock_until,"NEW"])
                else:
                    locked_players[element_id] = [[timestamp,lock_until,"NEW"]]
                print("Locking the new addition of ", global_players[element_id], " until ", lock_until)

                #break  # Once locked, stop checking further history for this player

            # Check if transitioning from 'I' to 'A'
            #if element_id ==386 and 1:
                #print(last_status,status, last_news, element_id)

            if last_status !=None:
                not_red = '25%' in str(last_news) or '50%' in str(last_news) or '75%' in str(last_news) or last_news in [25,50,75,"25","50","75"]
                not_red2 = '25%' in str(news) or '50%' in str(news) or '75%' in str(news) or news in [25,50,75,"25","50","75"]
                #fifty_old = '50' in str(last_news) or '75' in str(last_news)
                orange_old = '25%' in str(last_news) or last_news in [25,"25"]
                not_orange =  '50%' in str(news) or '75%' in str(news) or news in [50,75,"50","75"]
                not_orange =   '75%' in str(news) or news in [75,"75"]
                yellow_old = '50%' in str(last_news) or last_news in [50,"50"]
                not_yellow =  '75%' in str(news) or news in [75,"75"]
                cond1 = last_status.upper() in flag_letters and status.upper() == 'A' and  not not_red #lock if went from 0 to A
                cond2 = last_status.upper() in flag_letters and not_red2 and not not_red #lock if went from 0 to anything
                cond3 = last_status.upper() in flag_letters  and orange_old and ( not_orange or status.upper() == 'A')
                cond4 = last_status.upper() in flag_letters  and yellow_old and ( not_yellow)
                #cond4 = 0

                if cond1 or cond2:
                    # Check if news doesn't contain '25%', '50%', or '75%'
                    if last_status.upper() =="S":

                        susp_until = parse_suspension_until(last_news, timestamp)
                        if susp_until is not None and 0:
                            lock_until = susp_until + timedelta(days=7)
                            if 0:
                                first_gw = [d for d in deadlines3 if timestamp<d][0]
                                last_gw = [d for d in deadlines3 if lock_until<d][0]
                                if first_gw == last_gw and 1:

                                    #print("Changed from ",lock_until)
                                    lock_until = last_gw+ timedelta(days=1)
                            if deadline_lock_theory:
                                lock_until = next_deadline_after(susp_until)
                            #print("Locking the suspension of ", global_players[element_id], " until ", lock_until)
                        else:
                            # fallback to old behavior if we can't parse the news
                            lock_until = timestamp + timedelta(days=7)
                    else:
                        lock_until = timestamp + timedelta(days=8)
                        if deadline_lock_theory:
                            lock_until = next_deadline_after(lock_until)

                    #lock_until = timestamp + timedelta(days=2)

                    # Lock the player
                    if element_id in locked_players:
                        locked_players[element_id].append([timestamp,lock_until,last_status.upper()])
                    else:
                        locked_players[element_id] = [[timestamp,lock_until,last_status.upper()]]
                    #continue  # Once locked, stop checking further history for this player

                elif last_status.upper() in flag_letters and status.upper() == 'A' and  ('25' in str(last_news) or '50' in str(last_news)  ) or cond3 or cond4:
                    # Check if news doesn't contain '25%', '50%', or '75%'

                    lock_until = timestamp

                    #lock_until = timestamp + timedelta(minutes=15)

                    # Lock the player

                    if 1: #rice
                        if element_id in locked_players:
                            locked_players[element_id].append([timestamp,lock_until,last_status.upper()])
                        else:
                            locked_players[element_id] = [[timestamp,lock_until,last_status.upper()]]
                    #if element_id in flag_removed:
                        #flag_removed[element_id].append(timestamp)
                    #else:
                        #flag_removed[element_id]= [timestamp]
                elif (status.upper() == 'I' or status.upper() =="D") and last_status.upper() == 'A' and False:
                    print(global_players[element_id],status)
                    if element_id in flag_removed:
                        flag_removed[element_id].append(timestamp)
                    else:
                        flag_removed[element_id]= [timestamp]

            # Update last_status, last_news, and last_timestamp
            last_status = status
            last_news = news
            last_timestamp = timestamp

    return locked_players,flag_removed

locked_players,flag_removed = find_locked_players(element_data)

#for k,v in locked_players.items():
    #print(global_players[k],v)
#print("Flag Removed:", sorted(flag_removed.keys()))
#print("Flag Removed:", flag_removed)

import pandas as pd
def day_number_from_deadline(date2, deadlines2):
    deadlines = pd.to_datetime(deadlines2)
    date = pd.to_datetime(date2)

    # Find the previous and next deadlines
    previous_deadlines = deadlines[deadlines <= date]
    next_deadlines = deadlines[deadlines > date]

    # Get the most recent previous deadline
    previous_deadline = previous_deadlines.max() if not previous_deadlines.empty else None
    next_deadline = next_deadlines.min() if not next_deadlines.empty else None

    # Get the index of the previous deadline
    previous_index = deadlines.get_loc(previous_deadline) if previous_deadline is not None else None

    # Calculate days to previous and next deadlines
    days_to_previous = (date - previous_deadline).days if previous_deadline else None
    days_to_next = (next_deadline - date).days if next_deadline else None

    # Determine the closest deadline and return the day number and previous deadline index
    if days_to_previous is not None and days_to_next is not None:
        day_number = days_to_previous if abs(days_to_previous) <= abs(days_to_next) else -days_to_next
    elif days_to_previous is None:
        day_number = -days_to_next
    else:
        day_number = days_to_previous

    return day_number, previous_index

def get_status_at_date(element_id, given_date):
    red = 100
    previous_red = 100  # To track the previous 'news' value

    if element_id not in element_data:
        return None, 100, None, 100, 1.0  # Return default values if element_id not found

    # Sort the records for the given element_id by timestamp
    records = sorted(element_data[element_id], key=lambda x: x['timestamp'])

    latest_status = None
    previous_status = None
    fraction_of_day = 1.0

    day_start = given_date.replace(hour=1, minute=30)
    day_end = day_start + timedelta(days=1)

    for record in records:
        record_date = datetime.strptime(record['timestamp'], '%Y-%m-%d %H:%M')

        if record_date <= given_date:
            previous_status = latest_status  # Store the previous status
            latest_status = record['status']  # Update to current status
            previous_red = red  # Store previous 'news' value
            try:
                red = int(record['news'])
            except:
                if "25" in record['news']:
                    red = 25
                elif "50" in record['news']:
                    red = 50
                elif "75" in record["news"]:
                    red = 75
                elif latest_status!="A" and latest_status!="a" :
                    red = 0
                else:
                    red = 100
        else:
            if record_date.date() == given_date.date():
                time_active = record_date - given_date
                total_day_duration = day_end - day_start
                fraction_of_day = time_active.total_seconds() / total_day_duration.total_seconds()
            break

    # If no record is found before or on the given date, set earliest status
    if latest_status is None and records:
        latest_status = "A"

    return latest_status.upper(), red, previous_status, previous_red, fraction_of_day

#deadlines = ['2024-08-16','2024-08-24','2024-08-31', '2024-09-14','2024-09-21', '2024-09-28','2024-10-05','2024-10-19','2024-10-26']

ratios = {}
updates = {}
for k,v in result_all.items():
    if "_last" in k:
        try:
            gw = int(k[2:k.find("_")])
            idx = gw
            dead = deadlines[idx]
            All = result_all[dead]
            initial_push = {}
            for k2,v2 in All.items():
                initial_push[k2] = {}
                for k3,v3 in v2.items():
                    initial_push[k2][k3] = v3
                    if k2 in v:
                        initial_push[k2][k3] -= v[k2][k3]
            updates["GW"+str(gw+1)+"_initialpush"] = initial_push
        except:
            pass
result_all.update(updates)
prices = np.load("/home/liveFPL/mysite/livedata/now_prices.npy",allow_pickle=True).item()
per_min_gw = np.load("/home/liveFPL/mysite/predictor/per_min.npy",allow_pickle=True).item()
def get_threshold(gw):
    threshold = 190000
    t_for_falls = 170000
    if gw >=4:
        threshold = 183000
        t_for_falls = 167000
    if gw >=5:
        threshold = 176000
        t_for_falls = 156000
    if gw >=6:
        threshold = 172000
    if gw >=7:
        threshold = 168000
    if gw>=8:
        threshold = 158000
        t_for_falls = 138000
    if gw>=9:
        threshold = 154000
        t_for_falls = 133000
    if gw>=10:
        threshold = 150000 #### INVESTIGATE
        t_for_falls = 130000
    if gw>=11:
        threshold = 147000 #### INVESTIGATE
        t_for_falls = 130000
    if gw>=12:
        threshold = 143000 #### INVESTIGATE
        t_for_falls = 125000
    if gw>=13:
        threshold = 140000 #### INVESTIGATE
        t_for_falls = 121000
    if gw>=14:
        threshold = 136000 #### INVESTIGATE
        t_for_falls = 121000
    if gw>=15:
        threshold = 133500
    if gw>=16:
        threshold = 133500
    if gw>=17:
        threshold = 133500
    if gw>=18:
        threshold = 133500
    if gw>=19 and 1:
        threshold = 133500

    if gw>=24 and 1:
        threshold = 133500
    if gw>24:
        threshold = 133500
    if gw>28:
        threshold = 133500
    if gw>30:
        threshold = 128000

    fraction = main_fall
    fraction = t_for_falls*main_fall/main_threshold
    if gw >4 and False:
        fraction = 0.11

    if fraction < 0.11 and 1:
        fraction = 0.104
    if gw>=20:
        fraction = 0.11*0.83
    if gw > 23:
        threshold = threshold*0.89*0.98
        fraction = fraction*0.98
        if gw > 28 and 1:
            threshold = threshold*0.97
            fraction = fraction*0.97
        if gw > 29 and 1:
            fraction = fraction*0.98*0.97
        if gw > 30 and 1:
            threshold = threshold*0.94
        if gw > 31 and 1:
            threshold = threshold*0.89
            fraction = fraction*0.82
        if gw > 31 and 1:
            threshold = threshold*0.95
            fraction = fraction*0.95
        if gw > 33 and 1:
            threshold = threshold*1.05
            fraction = fraction*1.05
        if gw > 34 and 1:
            threshold = threshold*1.08
            fraction = fraction*1.02
        if gw > 35:
            threshold *= 0.97
        if gw > 36:
            threshold *= 0.9

    #fraction = 0.11
    print("Fraction is ",fraction)
    return threshold,fraction
main_threshold = 170000
for k,v in result_all.items():
    if k in deadlines[1:]:
        continue
    all_day = sum([v2["total_in"] for k2,v2 in v.items()])
    mini = {}
    if "GW" not in k:
        day,gw = day_number_from_deadline(k,deadlines)
        if gw ==None:
            gw = 0
        current_date = pd.to_datetime(k)

    elif "last" in k:
        day = -0.1
        gw = int(k[2:k.find("_")])

        current_date = pd.to_datetime(deadlines[gw])

    else:
        day = 0.1
        gw = int(k[2:k.find("_")])
        try:
            current_date = pd.to_datetime(deadlines[gw])
        except:
            continue
    for k2,v2 in v.items():
        mini[k2] = {}
        e1 = 0
        e2 = 0
        if v2['total_in']>0:
            e1 = v2['total_in_if_counts']/v2['total_in']
        if v2['total_out'] >0:
            e2 = v2['total_out_if_counts']/v2['total_out']
        mini[k2]['e1'] = e1
        mini[k2]['e2'] = e2

        mini[k2]["Gwday"] = day
        old_status,red,_,_ ,_= get_status_at_date(k2, current_date+timedelta(minutes=90))
        mini[k2]["status"] = old_status
        mini[k2]["in"] = v2['total_in']
        mini[k2]["out"] = v2['total_out']
        try:
            mini[k2]["ownership"] = selected[k2][gw]
        except:
            mini[k2]["ownership"] = 0
        mini[k2]["price"] = prices[k2]
        if gw==0:
            gw = 1
        if per_min_flag:
            try:
                mini[k2]["per_min"] = per_min_gw[gw]
            except:
                mini[k2]["per_min"] = 0
        if all_day_flag:
            mini[k2]["all_day"] = all_day

    ratios[k] = mini
print(sorted(ratios.keys()))
all_data = []
for k,v in ratios.items():
    for k2,v2 in v.items():
        all_data.append(v2)
print(len(all_data))
t = np.load("/home/liveFPL/mysite/vfpl/team_names.npy",allow_pickle=True).item()
team_names = {str(k):v for k,v in t.items()}
team_names_rev = {v:k for k,v in team_names.items()}
season = str(np.load("/home/liveFPL/mysite/season.npy",allow_pickle=True))

import xgboost as xgb
from sklearn.multioutput import MultiOutputRegressor
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_squared_error, r2_score
import joblib

# Assuming you already have your data as a DataFrame `df`
data = all_data
df = pd.DataFrame(data)

# Encode 'status' column (categorical) to numeric
df['status'] = df['status'].astype('category').cat.codes

# Define features (X) and target (y)
X = df.drop(['e1', 'e2'], axis=1)
y = df[['e1', 'e2']]

# Split the data into train and test sets
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# Standardize the features
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)
if retrain:
    # Train the XGBoost model
    xgb_model = xgb.XGBRegressor(n_estimators=100, random_state=42)
    multioutput_model = MultiOutputRegressor(xgb_model)
    multioutput_model.fit(X_train_scaled, y_train)

    # Predict on the test data
    y_pred = multioutput_model.predict(X_test_scaled)

    # Evaluate the model performance
    mse = mean_squared_error(y_test, y_pred)
    r2 = r2_score(y_test, y_pred)

    print('Mean Squared Error: ',mse)
    print('R-squared: ',r2)
    s=""
    if per_min_flag:
        s="2"
    s = str(season)+"-"+str(curgw-1)
    # Save the model
    joblib.dump(multioutput_model, '/home/liveFPL/mysite/predictor/xgboost_model'+s+'.pkl')

# Load the model later
s=""
if per_min_flag:
    s="2"
if from_bootstrap:
    s = "z3"

if new_season_model:
    model_season_corr = 1

    gw = curgw - 1
    loaded_model = None

    while gw >= 1:
        s = f"{season}-{gw}"
        path = f"/home/liveFPL/mysite/predictor/xgboost_model{s}.pkl"

        if os.path.exists(path):
            loaded_model = joblib.load(path)
            break

        gw -= 1

    if loaded_model is None:
        raise FileNotFoundError(
            f"No xgboost model found for season {season} before GW {curgw}"
        )
else:
    loaded_model = joblib.load('/home/liveFPL/mysite/predictor/xgboost_model'+s+'.pkl')

deadlines1 = [d[0:d.find("T")] for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)]
deadlines = [datetime.strptime(date_str, '%Y-%m-%d') for date_str in deadlines1]
#deadlines

last_deadline = deadlines[curgw-1]

#let's try to find fallers percentages
import pickle
import json,re
import random
from datetime import datetime, timedelta,date
from collections import defaultdict
import numpy as np
from tqdm import tqdm
import xgboost as xgb
from sklearn.multioutput import MultiOutputRegressor
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_squared_error, r2_score

# Load global players data
global_players = np.load("/home/liveFPL/mysite/livedata/"+str(curgw)+"_players.npy", allow_pickle=True).item()

#get_status_at_date(352,'2024-09-17')

deadlines1 = ['2024-08-24','2024-08-31', '2024-09-14','2024-09-21', '2024-09-28','2024-10-05','2024-10-19','2024-10-25']
deadlines1 = [d[0:d.find("T")] for d in np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)]

deadlines = [datetime.strptime(date_str, '%Y-%m-%d') for date_str in deadlines1]
# Initialize thresholds and cumulative net transfers
threshold = 170000

#reduction = 1 # 1 means no reduction

#double_mul = 0.4
thresholds = defaultdict(lambda: threshold)  # Starting threshold for each player
cumulative_net_transfers = defaultdict(int)
uncertainties = defaultdict(int)
doubled_thresholds = set()  # Set to track players with doubled thresholds

# End date for processing
end_date = datetime.strptime('2085-10-04', '%Y-%m-%d')
today = datetime.now()+timedelta(days = -1)

# Find the most recent deadline on or before today
last_deadline = max((d for d in deadlines if d <= today), default=None)
last_deadline = deadlines[curgw-1]
#last_deadline = deadlines[curgw-2]
#last_deadline = max((d for d in deadlines if d < max((d for d in deadlines if d <= today), default=None)), default=None)

recalls = []
recalls_r = []

recalls_f = []
rise_fff = []
fall_fff = []

precisions = []
# Dictionary to store price changes
price_changes = defaultdict(list)
locked = locked_players
dct = {}
rose_gw = []
fell_gw = []
carry_rose_gw = set()
carry_fell_gw = set()

# --- double-fall tracking ---
double_falls_log = []  # list of dicts: {"date": "YYYY-MM-DD", "id": int, "name": str, "mode": "tp|fn"}
overall_changes = defaultdict(int)
all_changes = defaultdict(int)
selected = np.load("/home/liveFPL/mysite/predictor/selected.npy",allow_pickle=True).item()
# Iterate over each date in the result dictionary
gw = 0
def linear_convert(value, input_min=5000, input_max=50000, start=4, end=3):
    # Calculate the slope
    slope = (end - start) / (input_max - input_min)
    # Apply the linear transformation
    output = start + slope * (value - input_min)
    return output
import joblib,random
import pandas as pd
from sklearn.preprocessing import StandardScaler
# Load the model
#loaded_model = joblib.load('/home/liveFPL/mysite/predictor/xgboost_model.pkl')
#scaler = StandardScaler()

def predict_eff(new_item):

    new_item['in'] = model_season_corr*new_item['in']
    new_item['out'] = model_season_corr*new_item['out']
    new_item['ownership'] = model_season_corr*new_item['ownership']

    #new_item = {'Gwday': 3, 'status': 'A', 'in': 2309, 'out': 1644, '': 568775, 'price': 9.2}
    # Assuming you have new data to predict
    new_data = pd.DataFrame([new_item])

    # Encode 'status' column using the same mapping as before
    new_data['status'] = new_data['status'].astype('category').cat.codes

    # Scale the features using the scaler fitted during training
    new_data_scaled = scaler.transform(new_data)

    # Make predictions with the loaded model
    new_predictions = loaded_model.predict(new_data_scaled)

    # Display the predictions
    predictions_df = pd.DataFrame(new_predictions, columns=['e1', 'e2'])
    e1 = max(predictions_df['e1'].iloc[0],0)
    e2 = max(predictions_df['e2'].iloc[0],0)
    return e1,e2

# Convert the keys (dates) to datetime objects
result_dates = [datetime.strptime(date_str, '%Y-%m-%d') for date_str in result.keys()]

# Get the latest date in the dict
latest_date = max(result_dates)

# Start from today
current_date = datetime.today()

# Iterate backwards from today to the latest date
while current_date >= latest_date:
    date_str = current_date.strftime('%Y-%m-%d')

    # Add the date to the dict with an empty value if missing
    if date_str not in result:
        result[date_str] = result[latest_date.strftime('%Y-%m-%d')]

    # Move to the previous day
    current_date -= timedelta(days=1)

import os
from datetime import datetime, timedelta

def load_snapshot(path):
    with open(path, "r") as f:
        return json.load(f)

def snapshot_path(base_dir, dt):
    # base_dir = '/home/liveFPL/mysite/predictor/elements'
    return os.path.join(base_dir, dt.strftime("%Y-%m-%d"), f"{dt.strftime('%H-%M')}.json")

def find_nearby_snapshot(base_dir, target_dt, window_minutes=70):
    # Try exact minute first
    p = snapshot_path(base_dir, target_dt)
    if os.path.exists(p):
        return p

    # Otherwise scan ±window for the nearest existing file
    best = None
    best_delta = None
    for delta in range(1, window_minutes + 1):
        for sign in (-1, +1):
            dt2 = target_dt + sign * timedelta(minutes=delta)
            q = snapshot_path(base_dir, dt2)
            if os.path.exists(q):
                best = q
                best_delta = delta
                break
        if best:
            break
    return best  # may be None

def calc_time_diff(yes):
    dead = np.load("/home/liveFPL/mysite/livedata/deadlines.npy",allow_pickle=True)
    file_date_str = yes.split('/')[-2]  # '2024-11-14'
    file_time_str = yes.split('/')[-1].split('.')[0]  # '04-02'

    # Combine the date and time strings into a single string and convert to datetime
    file_datetime_str = f"{file_date_str} {file_time_str.replace('-', ':')}"
    file_datetime = datetime.strptime(file_datetime_str, "%Y-%m-%d %H:%M")

    # Step 2: Find the most recent deadline
    # Convert all deadlines to datetime objects
    deadlines_datetime = [datetime.strptime(deadline, "%Y-%m-%dT%H:%M:%SZ") for deadline in dead]

    # Find the most recent deadline
    try:
        most_recent_deadline = max([d for d in deadlines_datetime if d <= file_datetime])
    except:
        most_recent_deadline = deadlines_datetime[0]

    # Step 3: Calculate the difference in minutes between the file datetime and the most recent deadline
    return (file_datetime - most_recent_deadline).total_seconds() / 60

prices = np.load("/home/liveFPL/mysite/livedata/now_prices.npy",allow_pickle=True).item()
wronged_falls = []
wronged_rises = []
after_dct = {}
before_dct = {}
#focus = 430 #Haaland
#focus = 38 #Konsa
#focus = 50 #Buendia
#focus = 392

#focus = 401
sus = [366,541,247,401,422]
sus = []
print_rises = 1
print_falls = 1
main_threshold = 170000
main_fall = 0.148
fraction = main_fall

# Path to the saved state file
state_path = "/home/liveFPL/mysite/predictor/fpl_state.pkl"

# Load the saved state if it exists
if os.path.exists(state_path) and use_saved_state:
    with open(state_path, "rb") as f:
        state = pickle.load(f)

    # Retrieve saved variables
    last_countz = state["last_countz"]
    uncertainties = state["uncertainties"]
    cumulative_net_transfers = state["cumulative_net_transfers"]
    dct = state["dct"]
    rose_gw = state["rose_gw"]
    fell_gw = state["fell_gw"]
    wronged_rises = state["wronged_rises"]
    wronged_falls = state["wronged_falls"]
    overall_changes = state["overall_changes"]
    current_date_saved = state["current_date"]
    gw = state["current_gameweek"]
    after_dct = state["after_dct"]
    before_dct = state["before_dct"]

    print("State loaded successfully.")
    print("For Sels ",cumulative_net_transfers[443])
else:
    current_date_saved = datetime.strptime('2005-10-04', '%Y-%m-%d')
    print("No saved state found. Initializing variables.")

def get_wr_wf_for_team(pid, dgw_teams, bgw_teams, dgw_theory, dgw_factor2, bgw_factor2,rose_gw,fell_gw):
    wr = 1.0
    wf = 1.0
    if dgw_theory:
        if global_teams[pid] in dgw_teams:
            wr = 1.0 / dgw_factor2
            wf = 1.0 / dgw_factor2
            if pid in rose_gw:
                wr *= double_mul
                wf *= double_mul
    if bgw_theory:
        if global_teams[pid] in bgw_teams:
            wr *= 1.0 / bgw_factor2
            wf *= 1.0 / bgw_factor2
            if pid in fell_gw:
                wr *= double_mul_fall
                wf *= double_mul_fall
    return wr, wf

dgw_teams = []
bgw_teams = []
for date_str in tqdm(sorted(result.keys())):

    current_date = datetime.strptime(date_str, '%Y-%m-%d')
    if current_date <= current_date_saved:
        continue
    if current_date.date() == last_deadline.date() and gw >2:
        threshold,fraction = get_threshold(gw)
    else:
        threshold,fraction = get_threshold(gw)
    print("Threshold", gw,threshold)
    thresholds = defaultdict(lambda: threshold)
    prediction = {}
    prediction2 = {}
    dayzz,_ = day_number_from_deadline(date_str,deadlines1)
    if dayzz ==0:
        dayzz = 0.1
    tp = 0
    fn = 0
    fp = 0
    tp_r = 0
    fn_r = 0
    fp_r = 0
    tp_f = 0
    fn_f = 0
    fp_f = 0
    fellz = []

    print(current_date)
    next_date = current_date+ timedelta(days=1)
    try:
        true_fallers = [k for k,v in np.load("/home/liveFPL/mysite/Prices/"+str(next_date.month)+"_"+str(next_date.day)+"_changes.npy",allow_pickle=True).item().items() if v ==-1]
        true_risers = [k for k,v in np.load("/home/liveFPL/mysite/Prices/"+str(next_date.month)+"_"+str(next_date.day)+"_changes.npy",allow_pickle=True).item().items() if v ==1]
    except Exception as e:
        print(e)
        true_fallers = []
        true_risers = []
    #for p in true_risers:
        #overall_changes[p] += 1
    #for p in true_fallers:
        #overall_changes[p] -= 1
    damp = {}
    if current_date in deadlines:
        gw +=1
        print("NEW GAMEWEEK ",gw)
        #print("FELL: " ,fell_gw)
        try:
            print("ROSE: ",[global_players[p] for p in rose_gw])
        except:
            pass

        uncertainties = defaultdict(int)

        threshold,fraction = get_threshold(gw)
        #threshold -= 1000
        #print("reset muls bc deadline", date_str)
        doubled_thresholds = set()
        #threshold = threshold - 1500
        #if gw ==3:
            #threshold = 165000
        thresholds = defaultdict(lambda: threshold)

        iterate = list(set(rose_gw+fell_gw))

        for p in result[date_str].keys():
            m = 0
            if reduction !=0:
                m = 1/reduction

            #m = 1
            if global_teams[p] in dgw_teams and not discard_AM and 0:
                m = 0.8
            elif p in rose_gw and p in fell_gw: ##Reijnders case??
                print(global_players[p]," special case")
                continue
            elif p in rose_gw:
                m = deadline_discard_rise

                #m = 0.25 ## remove
            elif p in fell_gw:
                m = deadline_discard_fall
            #elif global_teams[p] in dgw_teams and cumulative_net_transfers[p]>0:
                #m = 0

            else:
                continue

            keyzz = 'GW'+str(gw-1)+"_lastpush"
            if keyzz in extras:
                if p in extras[keyzz]:
                    if m >0:
                        #condz = cumulative_net_transfers[p]+extras[keyzz][p]['total_in_if_counts'] - extras[keyzz][p]['total_out_if_counts'] > threshold
                        condz = 0
                        if  condz or waiting_for_data:
                            if p== focus:
                                print("before discard", cumulative_net_transfers[p])
                            cumulative_net_transfers[p] = cumulative_net_transfers[p]*m
                            if p== focus:
                                print("discarded overall to", cumulative_net_transfers[p])
                            #cumulative_net_transfers[p] = 0 ##REMOVE
                            #m = 0
                            wr, wf = get_wr_wf_for_team(p, dgw_teams, bgw_teams, dgw_theory, dgw_factor2, bgw_factor2,rose_gw,fell_gw)
                            lastpush_net = wr*extras[keyzz][p]['total_in_if_counts'] - wf*extras[keyzz][p]['total_out_if_counts']
                            cumulative_net_transfers[p] -= (1 - reduction*m) * lastpush_net
                            if p== focus:
                                print("discarded last day to overall of", cumulative_net_transfers[p])
                                print("btw last day was", extras[keyzz][p]['total_in_if_counts'] - extras[keyzz][p]['total_out_if_counts'])
                        else: #welbeck Justin fix, for now
                            #redu = reduction
                            #if p in rose_gw:
                                #mm = deadline_discard_rise
                            #else:
                                #mm = deadline_discard_fall
                            mm = m
                            if p== focus:
                                print("Discarding ", global_players[p], "from ",cumulative_net_transfers[p] )
                                print("btw last day was", extras[keyzz][p]['total_in_if_counts'] - extras[keyzz][p]['total_out_if_counts'])
                            if use_weighting:
                                wr = w_rise if p in rose_gw else 1.0
                                wf = w_fall if p in fell_gw else 1.0

                                cumulative_net_transfers[p] -= (1-wr)*(extras[keyzz][p]['total_in_if_counts'])+(1-wf)*( - extras[keyzz][p]['total_out_if_counts'])
                                if p== focus:
                                    print(wr,wf,fell_gw,rose_gw)
                                    print("will remove the following from him: ",cumulative_net_transfers[p])
                            else:
                                wr, wf = get_wr_wf_for_team(p, dgw_teams, bgw_teams, dgw_theory, dgw_factor2, bgw_factor2,rose_gw,fell_gw)
                                lastpush_net = wr*extras[keyzz][p]['total_in_if_counts'] - wf*extras[keyzz][p]['total_out_if_counts']

                                cumulative_net_transfers[p] = cumulative_net_transfers[p] * mm
                                cumulative_net_transfers[p] -= (1 - mm) * lastpush_net

                            #cumulative_net_transfers[p] = 0 ##REMOVE

            elif curgw < gw or waiting_for_data:
                cumulative_net_transfers[p] = cumulative_net_transfers[p]*m
                damp[p] = reduction*m
        if 0:
            for p in rose_gw:
                if current_date < last_deadline or 1:
                    if 1:
                        keyzz = 'GW'+str(gw-1)+"_lastpush"
                        if p in extras[keyzz]:
                            cumulative_net_transfers[p] -= (1-0.5*double_mul)*(extras[keyzz][p]['total_in_if_counts'] - extras[keyzz][p]['total_out_if_counts'])
                            #cumulative_net_transfers[p] -= (1-double_mul)*(extras[keyzz][p]['total_in_if_counts'])
                    else:
                        pass

            for p in fell_gw:
                if current_date < last_deadline or 1:
                    keyzz = 'GW'+str(gw-1)+"_lastpush"
                    if p in extras[keyzz]:
                        cumulative_net_transfers[p] -= (1-0.5*double_mul_fall)*(extras[keyzz][p]['total_in_if_counts'] - extras[keyzz][p]['total_out_if_counts'])
                        #cumulative_net_transfers[p] += (1-double_mul_fall)*(extras[keyzz][p]['total_out_if_counts'])
                else:
                    pass
            #if 1:
                #continue
                #print(global_players[p],cumulative_net_transfers[p])
                #cumulative_net_transfers[p] = 0
        old_rose_gw = rose_gw.copy()
        old_fell_gw = fell_gw.copy()
        carry_rose_gw = set(old_rose_gw)
        carry_fell_gw = set(old_fell_gw)
        rose_gw = []
        fell_gw = []
        wronged_falls = []
        wronged_rises = []
    if current_date > end_date:
        break  # Stop processing after the end date

    if current_date >= last_deadline:
        instant = False
        before_dct = after_dct.copy()
        if current_date == last_deadline:
            last_countz = 0
        try:

            yes = "/home/liveFPL/mysite/predictor/elements/"+str(next_date.date())+"/01-31.json"
            try:
                with open(yes, "r") as file:
                    yess = json.load(file)
            except:
                yes = "/home/liveFPL/mysite/predictor/elements/"+str(next_date.date())+"/01-32.json"
            try:
                with open(yes, "r") as file:
                    yess = json.load(file)
            except:
                zzz
                yes = "/home/liveFPL/mysite/predictor/elements/"+str(next_date.date())+"/00-31.json"
                with open(yes, "r") as file:
                    yess = json.load(file)
            fraction_of_day_passed = 1
            after_dct = {}
            countz = 0

            for item in yess:
                countz+= item["transfers_in_event"]
            time_difference = calc_time_diff(yes)
            per_min = countz*1.05*main_threshold/(get_threshold(gw)[0]*time_difference)
            print("yes for wrong path", yes)
            #print("countz",countz, "last countz",last_countz )
            #all_day = countz - last_countz
            #last_countz += countz
        except:

            yes = str(np.load("/home/liveFPL/mysite/predictor/elements/last.npy",allow_pickle=True))

            latest_dt = datetime.strptime(yes[-21:-5], "%Y-%m-%d/%H-%M")

            # Build paths by recomputing the date folder from the adjusted timestamp
            # (works even when subtracting an hour crosses into the previous day)
            base_dir = os.path.dirname(os.path.dirname(yes))  # → '/home/liveFPL/mysite/predictor/elements'

            def minute_path(dt):
                return os.path.join(base_dir, dt.strftime("%Y-%m-%d"), f"{dt.strftime('%H-%M')}.json")

            dt  = latest_dt - timedelta(hours=1)
            for_instant  = minute_path(dt)

            dt2 = latest_dt - timedelta(minutes=59)
            for_instant2 = minute_path(dt2)

            dt3 = latest_dt - timedelta(minutes=61)
            for_instant3 = minute_path(dt3)

            time_str = yes.split('/')[-1].replace('.json', '').replace('-', ':')  # Extract and format time (e.g., "20:02")

            current_time = datetime.strptime(time_str, "%H:%M")
            day_start = current_time.replace(hour=1, minute=30)
            if current_time < day_start:
                day_start -= timedelta(days=1)  # Adjust to previous day if needed

            minutes_passed = (current_time - day_start).total_seconds() / 60
            fraction_of_day_passed = 1/( minutes_passed / (24 * 60))  # Full day is 1440 minutes
            hours_left = 24-(minutes_passed/60)
            print("Fraction: ",fraction_of_day_passed)
            after_dct = {}
            with open(yes, "r") as file:
                yess = json.load(file)
                print("I loaded the latest file of ",yes)
            try:
                for path in [for_instant, for_instant2, for_instant3]:
                    try:
                        with open(path, "r") as file:
                            hour_ago = json.load(file)
                            print("For instant is ",path)
                            break  # success → stop trying
                    except:
                        continue
                instant = True
                hour_ago_dct = {}
                for item in hour_ago:
                    hour_ago_dct[item["id"]] = item
            except:
                print("no instant")
                pass
        print("loading ",yes)
        countz = 0
        for item in yess:
            after_dct[item["id"]] = item
            countz+= item["transfers_in_event"]
        time_difference = calc_time_diff(yes)
        per_min = countz*1.05*main_threshold/(get_threshold(gw)[0]*time_difference)
        print("countz",countz, "last countz",last_countz, instant )
        all_day = countz - last_countz
        last_countz = countz
        #print("Per min",per_min*1.05)
    print("All day: ",all_day)
    # Iterate over each player (element) on this date
    # choose which prior-change sets should apply on this date
    active_rose_gw = rose_gw
    active_fell_gw = fell_gw
    if dayzz == 0.1:   # carried day / deadline boundary day
        active_rose_gw = carry_rose_gw
        active_fell_gw = carry_fell_gw
    zvs = gw
    if dayzz == 0.1:
        zvs = gw - 1

    fixtures_all = np.load("/home/liveFPL/mysite/planner/fixtures_names.npy", allow_pickle=True)

    def _dgw_bgw_for_index(idx):
        if idx < 0 or idx >= len(fixtures_all):
            return set(), set()
        c = Counter(flat(fixtures_all[idx]))
        c = {int(team_names_rev[t]): v for t, v in c.items()}  # team_id -> count
        dgw = {tid for tid, cnt in c.items() if cnt > 1}
        # BGW = teams with 0 fixtures that GW
        all_team_ids = {int(v) for v in team_names_rev.values()}
        bgw = all_team_ids - set(c.keys())
        return dgw, bgw

    # Enforce rules in BOTH weeks: current GW and the adjacent one (two-week window)
    dgw0, bgw0 = _dgw_bgw_for_index(zvs)
    dgw1, bgw1 = _dgw_bgw_for_index(zvs)
    if extend_two_weeks:
        dgw1, bgw1 = _dgw_bgw_for_index(zvs-1)

    dgw_teams = sorted(dgw0 | dgw1)
    bgw_teams = sorted(bgw0 | bgw1)
    if print_nti or print_rises or print_falls:
        mode = "damping" if dgw_theory else "thresholds"
        print(f"[DGW rules: {('ON' if (dgw_teams or bgw_teams) else 'off')} | mode={mode} | dgw_teams={len(dgw_teams)} bgw_teams={len(bgw_teams)}]")
    for element, data in result[date_str].items():

        if element in flag_removed and 1:
            if current_date.date() in [d.date() for d in flag_removed[element]] and element in cumulative_net_transfers :

                #print("flag_removed",global_players[element],cumulative_net_transfers[element],overall_changes[element])
                if element==focus or 1:
                    print("flag_removed",global_players[element], cumulative_net_transfers[element])
                #if overall_changes[element] ==1:
                cumulative_net_transfers[element] = 0
                uncertainties[element] = [0,0]

        cont = False
        unlock_percentage = 1
        if element in locked and 1:
            for locked_data in locked[element]:
                if element == focus and 1:
                    print("LOCKO",abs(cumulative_net_transfers[element]),locked_data,current_date,locked_data[1] > current_date,locked_data[0].date() <= current_date.date())
                # --- RESET at the lock timestamp (within this day window) ---
                reset_ts = locked_data[0]
                lock_reason = locked_data[2] if len(locked_data) >= 3 else None

                #######NO LOCK IF POSITIVE NTI?????????
                if cumulative_net_transfers.get(element, 0) > 0 and lock_reason !="NEW":
                    #print("IGNORING SUSPENSION LOCK FOR", global_players[element])
                    continue
                day_start = current_date + timedelta(hours=1.5)
                day_end = day_start + timedelta(hours=24)   # same as next_date in your logic
                if day_start <= reset_ts < day_end:
                    if lock_reason !="S" or unpause_suspension:
                        cumulative_net_transfers[element] = 0
                    uncertainties[element] = [0, 0]
                # ----------------------------------------------------------

                time_now = locked_data[1] > next_date and locked_data[0].date() <= next_date.date()
                time_now = time_now or locked_data[1].date() == current_date.date()
                skip_lock = False
                if locked_data[1].date() == (locked_data[0]+timedelta(days=1)).date() and time_now:
                    try:
                        if (abs(cumulative_net_transfers[element]))<10000 and 0:
                            skip_lock = True
                    except:
                        pass

                if locked_data[1] > next_date and locked_data[0].date() <= next_date.date() and not skip_lock:
                    #print("LOCKing",global_players[element])
                    if lock_reason !="S" or unpause_suspension:
                        cumulative_net_transfers[element] = 0
                    uncertainties[element] = [0,0]
                    prediction[element] = 0
                    if locked_data[1].date() == next_date.date() and False:
                        day_start = next_date+timedelta(hours = 1.5)
                        day_end = day_start+timedelta(hours = 24)
                        time_active = locked_data[1] - day_start
                        total_day_duration = day_end - day_start
                        fraction_of_day = time_active.total_seconds() / total_day_duration.total_seconds()
                        unlock_percentage = 1- fraction_of_day
                        #print(global_players[element], "unlocked after ", fraction_of_day)
                    else:

                        cont = True
                    break
                elif locked_data[1].date() == current_date.date() and not skip_lock:

                    day_start = current_date+timedelta(hours = 1.5)
                    day_end = day_start+timedelta(hours = 24)
                    time_active = locked_data[1] - day_start

                    total_day_duration = day_end - day_start
                    fraction_of_day = time_active.total_seconds() / total_day_duration.total_seconds()
                    unlock_percentage = 1- fraction_of_day
                    if fraction_of_day <0:
                        unlock_percentage = 1
            if cont:
                continue

        # Load ownership data for the next day (1:00 AM)
        #ownership_percentage, status = load_ownership(element, current_date)
        #flag_mul = 1
        mul_fall = 1
        mul_rise = 1
        #old_status = status[0]
        try:
            ownership_percentage = max(selected[element][gw],0)
        except:
            try:
                ownership_percentage = max(selected[element][gw-1],0)
            except:
                ownership_percentage = 0
        old_status,red, oldies, reddies, fracties = get_status_at_date(element, current_date+timedelta(minutes = 90)+timedelta(days = 1))
        if element in rose_gw:
            mul_rise = double_mul
        if element in fell_gw:
            mul_fall = double_mul_fall

        #REMOVE
        if element ==290 and 0:
            red = 75
            print("red",red,"reddies",reddies)
        if old_status in flag_letters:

            mul_fall = 1/(2.75*0.97)
            if old_status == "N" and red ==0:
                mul_fall = 1/(0.88*3.05)
            elif old_status !="S":
                if red >24 and red <100:
                    mul_fall = 1/1.82
                if red >49 and red <100:
                    mul_fall = 1/1.75
                if red >74 and red <100:
                    mul_fall = 1/1.65
                    #mul_fall = 1

            else:
                mul_fall = 1/2.65
            overall_mul = 1
            if gw <4:
                overall_mul = 1/0.85
            mul_fall = overall_mul*mul_fall
        if fracties < 1 and 0:
            mul_fall2 = 1
            if oldies in flag_letters:

                mul_fall2 = 1/2
                if oldies !="S":
                    if reddies >24 and reddies <100:
                        mul_fall2 = 1/2
                    if reddies >49 and reddies <100:
                        mul_fall2 = 1/1.9
                    if reddies >74 and reddies <100:
                        mul_fall2 = 1/1.6
                        #mul_fall2 = 1
            mul_fall = fracties*mul_fall + (1-fracties)*mul_fall2

        net_transfers = mul_rise* data['total_in_if_counts'] - mul_fall * data['total_out_if_counts']
        net_transfers = 0
        mulz = min(mul_rise,mul_fall)
        if current_date <= last_deadline and not waiting_for_data:
            #net_transfers = mul_rise* data['total_in_if_counts'] - mul_fall * data['total_out_if_counts']

            #net_transfers = mulz* data['total_in_if_counts'] - mulz * data['total_out_if_counts']
            #BIG CHANGE
            if unlock_percentage <1:
                unlock_percentage  = unlock_percentage*1.3
            if unlock_percentage >1:
                unlock_percentage = 1
            wr = w_rise if element in rose_gw else 1.0
            wf = w_fall if element in fell_gw else 1.0
            if global_teams[element] in dgw_teams and dgw_theory:
                wr =1/dgw_factor2
                wf =1/dgw_factor2
                # extra damping for a second rise during DGW
                if element in active_rose_gw:
                    wr *= double_mul
                    wf *= double_mul
                #print(global_players[element], " DGW rule")
            if global_teams[element] in bgw_teams and bgw_theory:
                wf *=1/bgw_factor2
                wr *=1/bgw_factor2
                # extra damping for a second fall during BGW
                if element in active_fell_gw:
                    wf *= double_mul_fall
                    wr *= double_mul_fall

                if element == focus:
                    print(f"[BGW-FELL LIVE] {global_players[element]} factor = {wr:.4f}")

            net_transfers = wr*unlock_percentage* data['total_in_if_counts'] - wf* unlock_percentage * data['total_out_if_counts']
            if element==focus:
                print("New data", net_transfers)

        if current_date >= last_deadline:
            try:
                new_in_transfers = after_dct[element]['transfers_in_event']
            except:
                new_in_transfers = 0
            try:
                new_out_transfers = after_dct[element]['transfers_out_event']
            except:
                new_out_transfers = 0

            if waiting_for_data:

                new_in_transfers = after_dct[element]['transfers_in']
                new_out_transfers = after_dct[element]['transfers_out']

            if before_dct == {}:
                #{ 'Gwday': -2, 'status': 'A', 'in': 3037, 'out': 9612, 'ownership': 0, 'price': 8.0}

                if old_status not in flag_letters:
                    mulz = 1

            else:
                if waiting_for_data:

                    change_in = new_in_transfers- before_dct[element]['transfers_in']
                    change_out = new_out_transfers- before_dct[element]['transfers_out'] #x + y
                    change_in_new = after_dct[element]['transfers_in_event']
                    change_out_new = after_dct[element]['transfers_out_event']
                    # need x + red *y

                    if element in damp and curgw >= gw:
                        if element == 491:
                            print(global_players[element],"in old changes", cumulative_net_transfers[element])
                            print("befores: ",change_in,change_out,change_in_new,change_out_new)
                        change_in  = damp[element]*change_in  + (1- damp[element])*change_in_new
                        change_out  = damp[element]*change_out  + (1- damp[element])*change_out_new
                        if element == 491:
                            print("afters: ",change_in,change_out)
                    new_in_transfers = unlock_percentage*change_in
                    new_out_transfers = unlock_percentage*change_out

                else:
                    try:
                        new_in_transfers -= before_dct[element]['transfers_in_event']
                    except:
                        pass
                    try:
                        new_out_transfers -= before_dct[element]['transfers_out_event']
                    except:
                        pass
                    new_in_transfers = unlock_percentage*new_in_transfers
                    new_out_transfers = unlock_percentage*new_out_transfers

                if curgw < gw and element in damp:
                    new_in_transfers = damp[element]*new_in_transfers
                    new_out_transfers = damp[element]*new_out_transfers

                #print("net for day: ",element,net_transfers)
            #dayzz = -2
            new_item = {"Gwday":dayzz,"status":old_status,"in": fraction_of_day_passed*new_in_transfers, "out":fraction_of_day_passed*new_out_transfers,'ownership':ownership_percentage, "price": prices[element] }

            if per_min_flag:
                new_item["per_min"] = per_min
            if all_day_flag:
                new_item["all_day"] = all_day*fraction_of_day_passed
            effective1,effective2 =  predict_eff(new_item)
            if effective2 < 0.15 and no_low_eff:
                #print("I am in no low eff for ",global_players[element], new_item['out'],effective2)
                #print(global_players[element],new_item,effective1,effective2)
                effective2 = 0.2
            if effective1 < 0.15 and no_low_eff:
                effective1 = 0.2
            if only_before_deadline:
                effective1 = 0
                effective2 = 0
            #effective1 = 0
            #effective2 = 0
            if new_item['in'] >0 or new_item['out'] >0:
                todays[element] = [types[element], new_in_transfers,new_out_transfers]

            if element in sus:
                print(global_players[element],new_item,effective1,effective2)
            if old_status =="A" or 1:
                WC = WC_original

                if dayzz in slow_days:
                    WC = WC2
                if dayzz == -1:
                    if effective1 >0.8:
                        effective1 = effective1*fac_last*WC
                    else:
                        effective1 = effective1*fac_last* (1-((1-WC)*0.5))

                    if effective2 >0.8:
                        effective2 = effective2*fac_last*WC
                    else:
                        effective2 = effective2*fac_last* (1-((1-WC)*0.5))

                    #effective2 = effective2*1.05
                else:

                    if effective1 >0.8:
                        effective1 = effective1*fac_always*WC_original
                    else:
                        effective1 = effective1*fac_always* (1-((1-WC_original)*0.5))
                    if effective2 >0.8 and 0:
                        effective2 = effective2*fac_always*WC
                    else:
                        effective2 = effective2*fac_always* (1-((1-WC)*0.5))

            if element in pss and 1:

                #effective1 = max(effective1*1.41,0.9)
                effective1 = effective1*1.4
                #effective2 = effective2*0.6
                #print(global_players[element], "special", effective2)
            if element in pss2 :
                effective2 = effective2*1.3
                effective1 = effective1*0.6
            if element == focus and False:
                effective1 = 0
                effective2 = 1
            if element in wronged_falls and 0:
                effective2 = effective2* damping
            if element in wronged_rises:
                effective1 = effective1* damping

            if increase_eff:
                effective1 = effective1/damping
                effective2 = effective2/damping
            #if element in rose_gw:
                #effective1 = rise_weight * effective1
            #if element in fell_gw:
                #effective2 = fall_weight * effective2

            if dgw_theory:
                if global_teams[element] in dgw_teams:
                    effective1 =effective1/dgw_factor2
                    effective2 = effective2/dgw_factor2
                    if element in rose_gw:
                        effective1 *= double_mul
                        effective2 *= double_mul
                   #print(global_players[element], " DGW rule")
            if bgw_theory:
                if global_teams[element] in bgw_teams:
                    effective2 =effective2/bgw_factor2
                    effective1 =effective1/bgw_factor2
                    if element in fell_gw:
                        effective1 *= double_mul_fall
                        effective2 *= double_mul_fall

            #net_transfers += mulz*effective1*new_in_transfers - mulz*effective2*new_out_transfers
            #BIG CHANGE
            net_transfers += 1*effective1*new_in_transfers - 1*effective2*new_out_transfers
            uncertainty_up = (unsure_factor-1)*effective1*new_in_transfers - ((1/unsure_factor)-1)*effective2*new_out_transfers
            uncertainty_down = -(unsure_factor-1)*effective2*new_out_transfers + ((1/unsure_factor)-1)*effective1*new_in_transfers
            if element in uncertainties:
                uncertainties[element] = [uncertainty_up+uncertainties[element][0],uncertainty_down+uncertainties[element][1] ]
            else:
                uncertainties[element] = [uncertainty_up,uncertainty_down ]
            #predicted_extra_transfers =  (fraction_of_day_passed-1)* (mulz*effective1*new_in_transfers - mulz*effective2*new_out_transfers)
            #BIG CHANGE

            if instant :
                inz_hr = -effective1*(hour_ago_dct[element]['transfers_in']-after_dct[element]['transfers_in'])
                outz_hr = -effective2*(hour_ago_dct[element]['transfers_out']-after_dct[element]['transfers_out'])
                hr_rate = inz_hr-outz_hr
                if element == focus:
                    print("hourly rate", hr_rate, inz_hr, outz_hr)
                if hours_left>2 and abs(hr_rate)> 10000:
                    predicted_extra_transfers = hr_rate+(hours_left-1)*0.15*hr_rate
                elif hours_left>2 and abs(hr_rate)> 6000:
                    predicted_extra_transfers = hr_rate+(hours_left-1)*0.5*hr_rate
                else:
                    predicted_extra_transfers = hr_rate*hours_left
            else:
                predicted_extra_transfers =  (fraction_of_day_passed-1)* (1*effective1*new_in_transfers - 1*effective2*new_out_transfers)
            #print(global_players[element],new_item,effective1,effective2)
            if element==focus and 1 :
                print(effective1,effective2,new_in_transfers,new_out_transfers)
                print(new_item)
                print("Net in",net_transfers)
                print("cumulative before",cumulative_net_transfers[element])
                print("Uncertainty: ", uncertainties[element])
        cumulative_net_transfers[element] += net_transfers

        #ownership_percentage, status = load_ownership(element, next_day,gw = gw)
        #if element ==interest:
            #print(current_date, ":", cumulative_net_transfers[element],ownership_percentage)
        #if status =="A" and old_status =="I":
            #locked[element] = (current_date + timedelta(days=8)).strftime('%Y-%m-%d')
            #print("I am locking "+global_players[element] +" until ", locked[element])
            #cumulative_net_transfers[element] = 0
            #continue

        if ownership_percentage < 200000 and gw > 4 and False:
            fraction = 0.12
        #fraction = 0.13
        if gw >1 and False:
            fraction = 0.15
        #BIG CHANGE
        fall_threshold = fraction * ownership_percentage/mul_fall  # Example threshold calculation
        if ownership_percentage > 500000:
            fall_threshold = fall_threshold*0.98 #high owned players tend to be ML more sensitive
        elif ownership_percentage < 15000:
            fall_threshold = fall_threshold*1

        #fall_threshold = fraction * ownership_percentage  # Example threshold calculation

        if element == focus:
            print("fall threshold for focus is ", fall_threshold,ownership_percentage,gw,overall_changes[element])
        if overall_changes[element] >0:
            #fall_threshold = min(fall_threshold,threshold)
            #BIG CHANGE

            #MIGHT EXPLAIN BRUNO, instead of the 2nd fall, also the fall after a rise, hmmm?
            if element in fell_gw:

            #if element in fell_gw or element in rose_gw and not (element in fell_gw and element in rose_gw):

                if element == focus and 1:
                    print("Decision on threshold for ",global_players[element],": ",fall_threshold,threshold/mul_fall)
                fall_threshold = max(fall_threshold,threshold/mul_fall)
            else:

                if element == focus and 1:
                    print("Decision on threshold for ",global_players[element],": ",fall_threshold,threshold/mul_fall)
                fall_threshold = min(fall_threshold,threshold/mul_fall)
            if element == focus and 0:
                print("Chosen fall threshold for ",global_players[element],": ",fall_threshold)
          #print(fracties,mul_fall)
        # Check for price rise
        #BIG CHANGE
        thresholds[element] = threshold /mul_rise

        if global_teams[element] in dgw_teams and dayzz not in [0.1,1] and not dgw_theory:
            thresholds[element] =thresholds[element]*dgw_factor
            #print(global_players[element], " DGW rule")
        if global_teams[element] in bgw_teams and dayzz not in [0.1,1] and not bgw_theory:
            fall_threshold *=bgw_factor
        if element ==focus and 1:
            print(current_date,"test ",old_status,red,element, global_players[element],cumulative_net_transfers[element],-fall_threshold, ownership_percentage,mul_rise,mul_fall,fracties,thresholds[element])
            #print(fall_threshold >0, ownership_percentage > 0, old_status!="U", types[element]!=5)
        if cumulative_net_transfers[element] > 0 and types[element]!=5:
            prediction[element] = cumulative_net_transfers[element]/thresholds[element]
            try:
                prediction2[element] = (predicted_extra_transfers+cumulative_net_transfers[element])/thresholds[element]
            except:
                prediction2[element] = prediction[element]

            if ownership_percentage and prediction2[element] < 1 and element in uncertainties:
                if prediction2[element]*thresholds[element] + uncertainties[element][0] > thresholds[element]:
                    if print_rises or print_falls:
                        print("****************************************")
                        print("Warning, there is potential missed rise here for ",global_players[element])
                        print("Will adjust prediction from ", prediction2[element], " to ", prediction2[element] + keep_unsure*uncertainties[element][0]/thresholds[element])
                        print("****************************************")
                    prediction[element] = prediction[element] + keep_unsure*uncertainties[element][0]/thresholds[element]
                    prediction2[element] = prediction2[element] + keep_unsure*uncertainties[element][0]/thresholds[element]

        elif fall_threshold >0 and ownership_percentage > 0 and old_status!="U" and types[element]!=5:
            prediction[element] = cumulative_net_transfers[element]/fall_threshold
            if element == focus:
                print("ok the prediction for our focus is ",prediction[element])
            try:
                prediction2[element] = (predicted_extra_transfers+cumulative_net_transfers[element])/fall_threshold
            except:
                prediction2[element] = prediction[element]

            if ownership_percentage > 100000 and prediction2[element] > -1 and element in uncertainties:
                if prediction2[element]*fall_threshold + uncertainties[element][1] < -fall_threshold:
                    if print_rises or print_falls:
                        print("****************************************")
                        print("Warning, there is potential missed fall here for ",global_players[element])
                        print("Will adjust prediction from ", prediction2[element], " to ", prediction2[element] + keep_unsure*uncertainties[element][1]/fall_threshold)
                        print("****************************************")
                    prediction[element] = prediction[element] + keep_unsure*uncertainties[element][1]/fall_threshold
                    prediction2[element] = prediction2[element] + keep_unsure*uncertainties[element][1]/fall_threshold

            if element in prevent:
                prediction[element] = random.uniform(-0.962, -0.965)
                prediction2[element] = prediction[element]+random.uniform(-0.001, 0.002)
            if element in force_fall:
                prediction[element]  = min(prediction.get(element, -1.05), -1.05)
                prediction2[element] = min(prediction2.get(element, -1.07), -1.07)

        #if cumulative_net_transfers[element] > thresholds[element] :
        else:
            continue
        if prediction2[element] > 1:
            #prediction[element] = cumulative_net_transfers[element]/thresholds[element]
            #price_changes[current_date].append((element, 'rise', cumulative_net_transfers[element], ownership_percentage))
            if element in true_risers:
                tp+=1
                tp_r +=1
                rise_fff.append(1)
                if print_rises:
                    print("Correct rise: ",global_players[element], prediction[element])
                cumulative_net_transfers[element] = 0
                uncertainties[element] = [0,0]
                overall_changes[element] +=1
                all_changes[element] +=1
                if element not in rose_gw:
                    rose_gw.append(element)
                if element in fell_gw and 0: #REIJNDERS
                    fell_gw.remove(element)
            else:
                fp+=1
                fp_r +=1
                if print_rises:
                    print("Wrong rise: ",global_players[element], "at ", cumulative_net_transfers[element]*100/thresholds[element], "%. Adjusted", prediction[element],prediction2[element])
                metric = int((cumulative_net_transfers[element]*100/thresholds[element])-100)+1
                #print(metric)
                rnds = []
                metric = 1
                for i in range(metric):
                    rnds.append(random.uniform(0.989, 0.992))
                rnd = max(rnds)
                if element !=hist:
                    cumulative_net_transfers[element] = rnd*thresholds[element]
                uncertainties[element] = [0,0]
                wronged_rises.append(element)

        # Calculate ownership-based fall threshold

        # Check for price fall
        #elif cumulative_net_transfers[element] < -fall_threshold and ownership_percentage > 0 and old_status!="U" and old_status!="L" :
        elif prediction2[element] <-1 and ownership_percentage > 0 and old_status!="U" and old_status!="L":
            #prediction[element] = -cumulative_net_transfers[element]/fall_threshold
            #print(global_players[element],old_status)
            #print(gw,current_date,"fell ",old_status,element, global_players[element],cumulative_net_transfers[element],-fall_threshold, ownership_percentage)
            #price_changes[current_date].append((element, 'fall', cumulative_net_transfers[element], ownership_percentage))
            if element in true_fallers:
                tp+=1
                tp_f +=1
                fall_fff.append(1)
                if print_falls:
                    print("Correct fall: ",global_players[element], old_status,red, prediction[element])
                if  dont_adjust_fallers:
                    collect_flag_fallers.append({"id":element,"s":old_status,"c":red,"nti":cumulative_net_transfers[element],"frac":fraction, "sel": ownership_percentage, "mul":mul_fall,"f_t":fall_threshold,"chng":overall_changes[element],"fell_gw": element in fell_gw })
                fellz.append(element)
                overall_changes[element] -=1
                all_changes[element] +=1
                cumulative_net_transfers[element] = 0
                uncertainties[element] = [0,0]
                if element in fell_gw:
                    print("ALERT DOUBLE FALL", global_players[element])
                    double_falls_log.append({
                        "date": next_date.date().isoformat(), # this is the actual price-change date
                        "id": int(element),
                        "name": str(global_players.get(element, element)),
                        "mode": "tp", # happened + you predicted it
                        })

                if element in rose_gw:
                    rose_gw.remove(element)
                else:
                    fell_gw.append(element)
            else:
                fp+=1
                fp_f +=1
                if print_falls:
                    print("Wrong fall: ",global_players[element], old_status,red, "at ", cumulative_net_transfers[element]*100/-fall_threshold, "%. Adjusted")
                m = 1
                if mul_fall <1 and False:
                    m = 0.95
                metric = int((cumulative_net_transfers[element]*100/-fall_threshold)-100)+1
                #print(metric)
                if metric <1:
                    metric = 1
                rnds = []
                for i in range(metric):
                    rnds.append(random.uniform(0.985*m, 0.994*m))
                rnd = max(rnds)
                rnd = 1
                if not dont_adjust_fallers and element != hist:
                    cumulative_net_transfers[element] = rnd*-fall_threshold
                uncertainties[element] = [0,0]
                wronged_falls.append(element)

        elif element in true_risers:
            fn +=1
            fn_r +=1
            rise_fff.append(cumulative_net_transfers[element]/thresholds[element])
            if print_rises:
                print("Not predicted rise: ",global_players[element], "at ", cumulative_net_transfers[element]*100/thresholds[element], "%. Adjusted")
            cumulative_net_transfers[element] = 0
            uncertainties[element] = [0,0]
            overall_changes[element] +=1
            all_changes[element] +=1
            if element not in rose_gw:
                rose_gw.append(element)
            if element in fell_gw:
                fell_gw.remove(element)

        elif element in true_fallers:
            fn +=1
            fn_f +=1
            if fall_threshold !=0:
                fall_fff.append(cumulative_net_transfers[element]/-fall_threshold)
            if print_falls:
                if fall_threshold ==0:
                    print("Not predicted fall: ",global_players[element], old_status,red, "at ", "was assumed locked", "%. Adjusted")
                else:
                    print("Not predicted fall: ",global_players[element], old_status,red, "at ", cumulative_net_transfers[element]*100/-fall_threshold, "%. Adjusted",cumulative_net_transfers[element])
            if  dont_adjust_fallers:
                collect_flag_fallers.append({"id":element,"s":old_status,"c":red,"nti":cumulative_net_transfers[element],"frac":fraction, "sel": ownership_percentage, "mul":mul_fall,"f_t":fall_threshold, "chng":overall_changes[element],"fell_gw": element in fell_gw })

            cumulative_net_transfers[element] = 0
            uncertainties[element] = [0,0]
            overall_changes[element] -=1
            all_changes[element] +=1
            if element in fell_gw:
                print("ALERT DOUBLE FALL", global_players[element])

                double_falls_log.append({
                    "date": next_date.date().isoformat(),   # price-change date
                    "id": int(element),
                    "name": str(global_players.get(element, element)),
                    "mode": "fn",  # happened but you missed it
                })
            if element not in fell_gw:
                fell_gw.append(element)
            if element in rose_gw:
                rose_gw.remove(element)
        if element in fake_rise:
            prediction[element] = random.uniform(0.992, 0.995)
            prediction2[element] = prediction[element]+random.uniform(0.012, 0.019)
        #if global_teams[element] in dgw_teams and dayzz ==0.1 and cumulative_net_transfers[element]>0:
            #cumulative_net_transfers[element] = 0

        #if element ==351:
            #print(current_date, ":", cumulative_net_transfers[element])
        #next_date = current_date+ timedelta(days=1)

    #print([global_players[e] for e in sorted(fellz)])
    #print([global_players[e] for e in sorted(true_fallers)])
    if print_falls:
        if tp+fn >0:
            print("Recall: ", tp*100/(tp+fn),"%")
            recalls.append(tp*100/(tp+fn))
        if tp_r+fn_r >0:
            print("Recall Risers: ", tp_r*100/(tp_r+fn_r),"%")
            recalls_r.append(tp_r*100/(tp_r+fn_r))
        if tp_f+fn_f >0:
            print("Recall Fallers: ", tp_f*100/(tp_f+fn_f),"%")
            recalls_f.append(tp_f*100/(tp_f+fn_f))
        if tp_f+fp_f >0:
            print("Precision Fallers: ", tp_f*100/(tp_f+fp_f),"%")
            precisions.append(tp_f*100/(tp_f+fp_f))

        print("***********")
        #dct2 = cumulative_net_transferss
    dct[current_date] = cumulative_net_transfers.copy()

    today = datetime.today().astimezone(pytz.utc) - timedelta(hours=1, minutes=31)
    current_date2 = current_date.replace(tzinfo=pytz.utc)

    if (today+timedelta(days=-1.0625)).date() == current_date2.date():

        # Define a dictionary to hold the state variables
        state = {
            "last_countz": last_countz,
            "uncertainties": uncertainties,
            "cumulative_net_transfers": cumulative_net_transfers,
            "doubled_thresholds": doubled_thresholds,

            "dct": dct,
            "rose_gw": rose_gw,
            "fell_gw": fell_gw,
            "overall_changes": overall_changes,
            "wronged_falls":wronged_falls,
            "wronged_rises":wronged_rises,

            "current_date": current_date,
            "current_gameweek": gw,
            "after_dct": after_dct,
            "before_dct": before_dct,
            # Add more variables as needed
        }
        print("Saving the state as of here")
        # Save the state to a file
        if not dont_adjust_fallers:
            with open("/home/liveFPL/mysite/predictor/fpl_state.pkl", "wb") as f:
                pickle.dump(state, f)

    if today > current_date2:
        latest_prediction = prediction
        latest_prediction2 = prediction2
# --- predictions from FPL bootstrap (model loop above still runs for todays/top_transfers/state) ---
def _pct_to_fraction(raw):
    try:
        return float(raw) / 100.0
    except (TypeError, ValueError):
        return 0.0

def _proj_by_offset(projections, offset):
    if not isinstance(projections, list):
        return None
    for row in projections:
        try:
            if int(row.get("offset", -1)) == offset:
                return row
        except (TypeError, ValueError):
            continue
    return None

def build_predictions_from_fpl(bootstrap=None):
    if bootstrap is None:
        bootstrap = requests.get("https://fantasy.premierleague.com/api/bootstrap-static/", timeout=30).json()
    prediction_now = {}
    prediction_tonight = {}
    for el in bootstrap.get("elements", []):
        pid = int(el["id"])
        if int(el.get("element_type") or 0) == 5:
            continue
        if el.get("price_change_locked_until"):
            prog = 0.0
            prog0 = 0.0
        else:
            prog = _pct_to_fraction(el.get("price_change_percent", 0))
            p0 = _proj_by_offset(el.get("price_change_projections"), 0)
            prog0 = _pct_to_fraction((p0 or {}).get("projected_percent", prog))
        prediction_now[str(pid)] = round(prog, 4)
        prediction_tonight[str(pid)] = round(prog0, 4)
    return prediction_now, prediction_tonight

if not dont_adjust_fallers:
    latest_prediction, latest_prediction2 = build_predictions_from_fpl()
    with open("/home/liveFPL/mysite/predictor/prediction2.json", 'w') as file:
        json.dump(latest_prediction, file, indent=4)
    with open("/home/liveFPL/mysite/predictor/prediction3.json", 'w') as file:
        json.dump(latest_prediction2, file, indent=4)
        #print(current_date, cumulative_net_transfers[351])
    np.save("/home/liveFPL/mysite/predictor/fraction_of_day_passed.npy",fraction_of_day_passed)
    print("Saved FPL predictions:", len(latest_prediction),
          "nonzero=", sum(1 for v in latest_prediction.values() if abs(v) > 0.001))

else:
    np.save("/home/liveFPL/mysite/predictor/collect_flag_fallers.npy",collect_flag_fallers)
if print_falls:
    print("Rises + Falls: ", np.mean(recalls),np.mean(precisions))
    print("Rises Recall: ", np.mean(recalls_r))
    print("Falls Recall: ", np.mean(recalls_f))
    print("Rises FFF Accuracy: ",100*np.mean(rise_fff))
    print("Falls FFF Accuracy: ",100*np.mean(fall_fff))

# Calculate the total transfers in per type for weighting purposes
player_data = todays
total_transfers_in_by_type = defaultdict(int)
for pid, (ptype, transfers_in, _) in player_data.items():
    total_transfers_in_by_type[ptype] += transfers_in

# Initialize dictionary to store the estimated number of transfers from each player to each other player
transfer_estimates = defaultdict(dict)

# Distribute transfers out proportionally to transfers in
for id_out, (type_out, _, transfers_out) in player_data.items():
    total_transfers_in = total_transfers_in_by_type[type_out]
    if total_transfers_in > 0:  # Avoid division by zero
        for id_in, (type_in, transfers_in, _) in player_data.items():
            if type_in == type_out and id_in != id_out:
                # Estimate transfers from id_out to id_in
                estimated_transfers = (transfers_out * transfers_in) / total_transfers_in
                transfer_estimates[id_out][id_in] = estimated_transfers

# Flatten the dictionary and sort by the number of estimated transfers
flat_list = [(k1, k2, v2) for k1, v1 in transfer_estimates.items() for k2, v2 in v1.items()]
flat_list.sort(key=lambda x: x[2], reverse=True)  # Sort descending by estimated transfers

# Extract the top 10 most common transfer estimates
top_20_pairs = flat_list[:80]

total = sum(total_transfers_in_by_type.values())
top_20_pairs = [[t[0], t[1], t[2], t[2]/total] for t in top_20_pairs]

# --- NEW: also write as minimal JSON (plain python types) ---
top_transfers_json_path = "/home/liveFPL/mysite/predictor/top_transfers.json"
top_20_pairs_json = [
    [int(a), int(b), float(c), float(d)]
    for (a, b, c, d) in top_20_pairs
]
with open(top_transfers_json_path, "w") as f:
    json.dump(top_20_pairs_json, f, separators=(",", ":"))
# ------------------------------------------------------------

np.save("/home/liveFPL/mysite/predictor/top_transfers.npy", top_20_pairs)

os.system("python3.8 /home/liveFPL/mysite/predictor/render.py")

from google.cloud import storage
from googleapiclient import discovery
from oauth2client.client import GoogleCredentials

project = 'possible-dream-241719'  # TODO: Update placeholder value.
j_file = '/home/liveFPL/eternal-byte-286706-f55d73c0d27c.json'
storage_client = storage.Client.from_service_account_json(j_file)

print(list(storage_client.list_buckets()))
def show_flag_transitions(element_id, element_data, global_players=None):
    name = global_players.get(element_id, str(element_id)) if global_players else str(element_id)
    hist = sorted(element_data.get(element_id, []), key=lambda r: r["timestamp"])
    print(f"\n{element_id} — {name}")
    last = None
    for r in hist:
        cur = (r["status"], str(r["news"]))
        if cur != last:
            print(f"{r['timestamp']}  status={r['status']}  news={r['news']}")
            last = cur

print(show_flag_transitions(hist, element_data, global_players))
from datetime import datetime, timedelta

import pandas as pd

def player_total_nti_table(pid):
    """
    One-arg.
    Reads from global:
      - dct: daily snapshots of cumulative_net_transfers (your true total after resets/locks/etc)
      - result: dict keyed by 'YYYY-MM-DD' with per-player daily totals (total_in/_out and *_if_counts)

    Shows:
      - Total NTI
      - Δ NTI
      - Transfers In (day)
      - Transfers Out (day)
      - Net (In-Out) for that day (raw counts basis)
    """

    if "dct" not in globals() or not dct:
        raise RuntimeError("dct not found — must run main loop first")

    name = global_players.get(pid, "") if "global_players" in globals() else ""
    title = f"{pid}" + (f" — {name}" if name else "")
    print("\n" + title)

    keys = sorted(k for k in dct if hasattr(k, "date"))

    rows = []
    prev = None

    has_result = ("result" in globals()) and isinstance(result, dict)

    for k in keys:
        date_str = k.date().isoformat()

        total_nti = int(dct[k].get(pid, 0))
        delta_nti = None if prev is None else total_nti - prev
        prev = total_nti

        # --- daily in/out from your stored result dict ---
        day_in = 0
        day_out = 0
        if has_result and date_str in result and pid in result[date_str]:
            rec = result[date_str][pid]
            # prefer the "counts" versions if present
            day_in = int(rec.get("total_in_if_counts", rec.get("total_in", 0)) or 0)
            day_out = int(rec.get("total_out_if_counts", rec.get("total_out", 0)) or 0)

        rows.append({
            "Date": date_str,
            "Total NTI": total_nti,
            "Δ NTI": delta_nti,
            "In": day_in,
            "Out": day_out,
            "Net (In-Out)": day_in - day_out,
        })

    df = pd.DataFrame(rows)

    # ---- formatting ----
    def fmt_int(x):
        if pd.isna(x):
            return ""
        return f"{int(x):,}"

    def fmt_delta(x):
        if pd.isna(x):
            return ""
        return f"{int(x):+,}"

    for col in ["Total NTI", "In", "Out", "Net (In-Out)"]:
        df[col] = df[col].map(fmt_int)
    df["Δ NTI"] = df["Δ NTI"].map(fmt_delta)

    return df
if print_nti:
    print(player_total_nti_table(hist).to_string(index=False, max_rows=None))
def upload_to_bucket(blob_name, path_to_file, bucket_name = 'livefpl', maxage = 60*60*24*2,nocache = True):
    """ Upload data to a bucket"""

    # Explicitly use service account credentials by specifying the private key
    # file.
    project = 'possible-dream-241719'  # TODO: Update placeholder value.
    j_file = '/home/liveFPL/eternal-byte-286706-f55d73c0d27c.json'
    storage_client = storage.Client.from_service_account_json(j_file)

    bucket = storage_client.get_bucket(bucket_name)
    blob = bucket.blob(blob_name)

    blob.upload_from_filename(path_to_file)
    if not nocache:
        blob.cache_control = "max-age=0"
        blob.patch()
    else:
        blob.cache_control = "max-age="+str(maxage)
        blob.patch()
    #returns a public url
    return blob.public_url

# --- print all double falls ever seen ---
if double_falls_log:
    from collections import defaultdict

    # sort by date then name
    double_falls_log_sorted = sorted(double_falls_log, key=lambda r: (r["date"], r["name"]))

    # (optional) collapse duplicates in case the same event is logged twice
    seen = set()
    unique = []
    for r in double_falls_log_sorted:
        key = (r["date"], r["id"], r["mode"])
        if key not in seen:
            seen.add(key)
            unique.append(r)

    print("\n================ DOUBLE FALLS (ever) ================")
    print(f"Count: {len(unique)}")
    for r in unique:
        print(f'{r["date"]}  |  {r["id"]:<4}  |  {r["name"]}  |  ({r["mode"]})')
    print("=====================================================\n")
else:
    print("\n================ DOUBLE FALLS (ever) ================")
    print("None found.")
    print("=====================================================\n")
url = upload_to_bucket("prediction.json","/home/liveFPL/mysite/predictor/prediction2.json",nocache = False,bucket_name = 'livefpl-private')
url = upload_to_bucket("prediction2.json","/home/liveFPL/mysite/predictor/prediction3.json",nocache = False,bucket_name = 'livefpl-private')
url = upload_to_bucket("prediction.json","/home/liveFPL/mysite/predictor/prediction2.json",nocache = False,bucket_name = 'livefpl')
url = upload_to_bucket("prediction2.json","/home/liveFPL/mysite/predictor/prediction3.json",nocache = False,bucket_name = 'livefpl')
url = upload_to_bucket("fraction_of_day_passed.npy","/home/liveFPL/mysite/predictor/fraction_of_day_passed.npy",nocache = False,bucket_name = 'livefpl')
url = upload_to_bucket("all_player_info.npy","/home/liveFPL/mysite/planner/all_player_info.npy",maxage=60*60,bucket_name = 'livefpl')
url = 'https://livefpl-api-489391001748.europe-west4.run.app/LH_api2/prices'
import requests,time
a = requests.get(url)

url = 'https://www.livefpl.net/prices_update'
a = requests.get(url)

print("uploaded to bucket and saved to mobile")
url = upload_to_bucket("top_transfers.npy","/home/liveFPL/mysite/predictor/top_transfers.npy",maxage=20*60,bucket_name = 'livefpl')
url = upload_to_bucket("top_transfers.json","/home/liveFPL/mysite/predictor/top_transfers.json",maxage=20*60,bucket_name='livefpl')
#url = upload_to_bucket("fdr2.json","/home/liveFPL/static/fdr2.json",maxage=20*60,bucket_name='livefpl')

try:
    upload_to_bucket(str(curgw)+"/clones.npy",'/home/liveFPL/mysite/Data/'+str(curgw)+'/clones.npy',nocache = False)
    upload_to_bucket(str(curgw)+"/clones_nocap.npy",'/home/liveFPL/mysite/Data/'+str(curgw)+'/clones_nocap.npy',nocache = False)
except:
    pass

from datetime import datetime

def find_ordered_jumpers(element_data, global_players):
    jumpers = []

    for element_id, history in element_data.items():
        # 1. Sort individual history to ensure we track the sequence correctly
        sorted_history = sorted(history, key=lambda x: x['timestamp'])

        last_news_val = None
        player_name = global_players.get(element_id, f"Unknown({element_id})")

        for record in sorted_history:
            news_str = str(record.get('news', ''))

            # Normalize news string to integer values
            current_val = None
            if '75' in news_str: current_val = 75
            elif '50' in news_str: current_val = 50
            elif '25' in news_str: current_val = 25
            elif record.get('status') == 'A': current_val = 100
            else: current_val = 0

            # 2. Check for the direct transition
            if last_news_val == 50 and current_val == 75:
                jumpers.append({
                    "id": element_id,
                    "name": player_name,
                    "timestamp": record['timestamp'],
                    "status": record['status'],
                    "news": record['news']
                })

            last_news_val = current_val

    # 3. Sort the final list of all found jumpers by date
    jumpers.sort(key=lambda x: x['timestamp'])
    return jumpers

# Run the search
ordered_results = find_ordered_jumpers(element_data, global_players)

# Display Output
print(f"{'Date':<18} | {'ID':<5} | {'Player Name':<20} | {'News Text'}")
print("-" * 75)
#for p in ordered_results:
    #print(f"{p['timestamp']:<18} | {p['id']:<5} | {p['name']:<20} | {p['news']}")
